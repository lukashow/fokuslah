import { describe, expect, it, vi } from 'vitest';
import { EMERGENCY_UNLOCK_PHRASES, WEB_ALLOWLIST_MAX } from '@fokuslah/shared';
import { FakeClock } from '../../common/clock/clock';
import { EnforcementInterceptsService } from './enforcement-intercepts.service';
import { EnforcementOverridesService } from './enforcement-overrides.service';
import { EnforcementPolicyService } from './enforcement-policy.service';
import type { EnforcementWritesRepository } from './enforcement-writes.repository';
import { insertBrowserIntercept } from './enforcement-intercept.repository';
import {
  emergencyCount,
  insertOverride,
  markAndAuditEmergency,
  overridePreferences,
} from './enforcement-overrides.repository';

vi.mock('./enforcement-intercept.repository', () => ({ insertBrowserIntercept: vi.fn() }));
vi.mock('./enforcement-overrides.repository', () => ({
  emergencyCount: vi.fn(),
  insertOverride: vi.fn(),
  markAndAuditEmergency: vi.fn(),
  overridePreferences: vi.fn(),
}));
const clock = new FakeClock(new Date('2027-01-01T00:00:00Z'));
const tx = {};
function setup() {
  vi.resetAllMocks();
  const repo = {
    withOwner: vi.fn((_owner: string, work: (cx: typeof tx) => Promise<unknown>) => work(tx)),
    preset: vi.fn(),
    list: vi.fn(),
    insertEntries: vi.fn(),
    activeSession: vi.fn(),
    settings: vi.fn(),
    patch: vi.fn(),
    remove: vi.fn(),
  };
  const db = repo as unknown as EnforcementWritesRepository;
  return {
    repo,
    policy: new EnforcementPolicyService(db, clock),
    overrides: new EnforcementOverridesService(db, clock),
    intercepts: new EnforcementInterceptsService(db, clock),
  };
}
describe('browser enforcement mutations', () => {
  it('normalizes before insertion and rejects malformed presets without partial copies', async () => {
    const { repo, policy } = setup();
    repo.list.mockResolvedValue([{ domain: 'first.com' }]);
    repo.insertEntries.mockResolvedValue([{ domain: 'example.co.uk' }]);
    const added = await policy.createAllowlist('u', {
      domain: 'https://topic.example.co.uk/path?secret=yes',
    });
    expect(added).toEqual({ domain: 'example.co.uk' });
    expect(repo.insertEntries).toHaveBeenCalledWith(tx, 'u', ['example.co.uk'], null, clock.now());
    repo.preset.mockResolvedValue({ id: 'p', items: ['valid.com', 'localhost'] });
    await expect(policy.copyAllowlist('u', 'p')).rejects.toMatchObject({
      code: 'VALIDATION_FAILED',
    });
    expect(repo.insertEntries).toHaveBeenCalledTimes(1);
    repo.preset.mockResolvedValue({
      id: 'p',
      items: ['sub.first.com', 'second.com', 'sub.second.com'],
    });
    await policy.copyAllowlist('u', 'p');
    expect(repo.insertEntries).toHaveBeenLastCalledWith(tx, 'u', ['second.com'], 'p', clock.now());
  });
  it('rejects duplicate/capped additions and an oversized preset without inserting', async () => {
    const { repo, policy } = setup();
    repo.list.mockResolvedValue(
      Array.from({ length: WEB_ALLOWLIST_MAX }, (_, i) => ({ domain: 'd' + i + '.com' })),
    );
    await expect(policy.createAllowlist('u', { domain: 'd0.com' })).rejects.toMatchObject({
      code: 'ALLOWLIST_ENTRY_EXISTS',
    });
    await expect(policy.createAllowlist('u', { domain: 'new.com' })).rejects.toMatchObject({
      code: 'ALLOWLIST_LIMIT',
    });
    repo.preset.mockResolvedValue({ id: 'p', items: ['d0.com', 'new.com'] });
    await expect(policy.copyAllowlist('u', 'p')).rejects.toMatchObject({ code: 'ALLOWLIST_LIMIT' });
    expect(repo.insertEntries).not.toHaveBeenCalled();
  });
  it('never records emergency phrases or allows wrong-locale/capped overrides', async () => {
    const { repo, overrides } = setup();
    repo.activeSession.mockResolvedValue(null);
    vi.mocked(overridePreferences).mockResolvedValue({
      locale: 'zh-CN',
      timezone: 'Asia/Kuala_Lumpur',
    });
    await expect(
      overrides.emergency('u', EMERGENCY_UNLOCK_PHRASES.ms, 'USER'),
    ).rejects.toMatchObject({ code: 'ENFORCEMENT_PHRASE_MISMATCH' });
    expect(emergencyCount).not.toHaveBeenCalled();
    vi.mocked(emergencyCount).mockResolvedValue(3);
    await expect(
      overrides.emergency('u', EMERGENCY_UNLOCK_PHRASES['zh-CN'], 'USER'),
    ).rejects.toMatchObject({ code: 'ENFORCEMENT_UNLOCK_LIMIT' });
    expect(insertOverride).not.toHaveBeenCalled();
    vi.mocked(emergencyCount).mockResolvedValue(0);
    vi.mocked(insertOverride).mockResolvedValue('override');
    await overrides.emergency('u', EMERGENCY_UNLOCK_PHRASES['zh-CN'], 'USER');
    expect(insertOverride).toHaveBeenCalledWith(tx, 'u', null, 'EMERGENCY_UNLOCK', clock.now(), 5);
    expect(markAndAuditEmergency).toHaveBeenCalledWith(
      tx,
      'u',
      'USER',
      'override',
      null,
      clock.now(),
    );
  });
  it('limits temporary unlocks to 1–15 minutes on manual pause/break; no emergency audit', async () => {
    const { repo, overrides } = setup();
    expect(() => overrides.temporary('u', 16)).toThrow();
    repo.activeSession.mockResolvedValue({ id: 's', phase: 'FOCUS', runState: 'AUTO_PAUSED' });
    await expect(overrides.temporary('u', 1)).rejects.toMatchObject({
      code: 'ENFORCEMENT_UNLOCK_NOT_ALLOWED',
    });
    repo.activeSession.mockResolvedValue({ id: 's', phase: 'LONG_BREAK', runState: 'RUNNING' });
    await overrides.temporary('u', 15);
    expect(insertOverride).toHaveBeenCalledWith(tx, 'u', 's', 'TEMPORARY_UNLOCK', clock.now(), 15);
    expect(markAndAuditEmergency).not.toHaveBeenCalled();
  });
  it('rejects nonminimal browser/Android signals, skips idle users and clamps to the trusted session clock', async () => {
    const { repo, intercepts } = setup();
    const e = {
      id: 'e',
      target: 'example.com',
      platform: 'WEB' as const,
      occurredAt: '2028-01-01T00:00:00Z',
    };
    expect(() =>
      intercepts.record('u', { events: [{ ...e, platform: 'ANDROID', target: 'com.example' }] }),
    ).toThrow();
    expect(() =>
      intercepts.record('u', { events: [{ ...e, target: 'https://example.com/private' }] }),
    ).toThrow();
    expect(repo.withOwner).not.toHaveBeenCalled();
    repo.activeSession.mockResolvedValue(null);
    expect(await intercepts.record('u', { events: [e] })).toEqual({ accepted: 0 });
    expect(insertBrowserIntercept).not.toHaveBeenCalled();
    const start = new Date(+clock.now() - 60_000);
    repo.activeSession.mockResolvedValue({ id: 's', startedAt: start });
    vi.mocked(insertBrowserIntercept).mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    expect(
      await intercepts.record('u', {
        events: [e, { ...e, id: 'old', occurredAt: '2026-01-01T00:00:00Z' }],
      }),
    ).toEqual({ accepted: 1 });
    expect(insertBrowserIntercept).toHaveBeenNthCalledWith(
      1,
      tx,
      'u',
      's',
      'old',
      'example.com',
      start,
      clock.now(),
    );
    expect(insertBrowserIntercept).toHaveBeenNthCalledWith(
      2,
      tx,
      'u',
      's',
      'e',
      'example.com',
      new Date(+clock.now() + 5000),
      clock.now(),
    );
  });
});
