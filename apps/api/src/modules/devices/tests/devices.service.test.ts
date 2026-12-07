import { describe, expect, it, vi } from 'vitest';
import { DEVICE_ACTIVE_MAX } from '@fokuslah/shared';
import type { RegisterDeviceInput } from '@fokuslah/schemas';
import { FakeClock } from '../../../common/clock/clock';
import type { DevicesRepository } from '../devices.repository';
import { DevicesService } from '../devices.service';

const owner = '10000000-0000-4000-8000-000000000001',
  sid = '10000000-0000-4000-8000-000000000002';
const actor = { id: owner, authSessionId: sid, clientType: 'EXTENSION' } as const;
const input: RegisterDeviceInput = {
  installationId: '10000000-0000-4000-8000-000000000003',
  name: 'Chrome',
  type: 'BROWSER_EXTENSION',
  platform: 'CHROME',
  appVersion: '1.0',
};
const now = new Date('2026-01-01T00:00:00.000Z');
const live = { revokedAt: null, expiresAt: new Date(+now + 1000) };
const device = {
  id: '10000000-0000-4000-8000-000000000004',
  type: input.type,
  platform: input.platform,
  name: input.name,
  appVersion: input.appVersion,
  capabilities: ['WEB_BLOCKING'],
  lastSeenAt: now,
  revokedAt: null,
  createdAt: now,
  updatedAt: now,
};
function fixture(on = true) {
  const tx = {};
  const repo = {
    withOwner: vi.fn((_id: string, work: (cx: typeof tx) => Promise<unknown>) => work(tx)),
    authSession: vi.fn().mockResolvedValue(live),
    installation: vi.fn().mockResolvedValue(undefined),
    activeCount: vi.fn().mockResolvedValue(0),
    insert: vi.fn().mockResolvedValue(device),
    bind: vi.fn().mockResolvedValue(device),
    setAndroidBlockingCapability: vi.fn().mockResolvedValue(device),
  };
  const realtime = {
    disconnectSession: vi.fn(),
    toUser: vi.fn(),
  };
  const presence = {
    onlineDeviceIds: vi.fn().mockResolvedValue(new Set<string>()),
  };
  const svc = new DevicesService(
    repo as unknown as DevicesRepository,
    new FakeClock(now),
    realtime as any,
    presence as any,
    { FEATURE_BROWSER_ENFORCEMENT: on },
  );
  return { repo, svc, tx };
}

describe('M7-02 authenticated registration', () => {
  it('does not touch the registry if the flag is off or the caller is not an extension', () => {
    const disabled = fixture(false);
    expect(() => disabled.svc.register(actor, input)).toThrow(
      expect.objectContaining({ code: 'FEATURE_DISABLED' }),
    );
    expect(disabled.repo.withOwner).not.toHaveBeenCalled();
    const { repo, svc } = fixture();
    for (const clientType of ['ANDROID', 'CAMERA_COMPANION', 'WEB'] as const) {
      expect(() => svc.register({ ...actor, clientType }, input)).toThrow();
    }
    expect(repo.withOwner).not.toHaveBeenCalled();
  });
  it.each([undefined, { ...live, revokedAt: now }, { revokedAt: null, expiresAt: now }])(
    'requires a current nonrevoked extension auth session',
    async (session) => {
      const { repo, svc } = fixture();
      repo.authSession.mockResolvedValue(session);
      await expect(svc.register(actor, input)).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
      expect(repo.installation).not.toHaveBeenCalled();
    },
  );
  it('FR-DEV-08: counts active devices only for a new installation, within the owner transaction', async () => {
    const { repo, svc, tx } = fixture();
    repo.activeCount.mockResolvedValueOnce(DEVICE_ACTIVE_MAX);
    await expect(svc.register(actor, input)).rejects.toMatchObject({ code: 'DEVICE_LIMIT' });
    expect(repo.insert).not.toHaveBeenCalled();
    await expect(svc.register(actor, input)).resolves.toEqual(device);
    expect(repo.withOwner).toHaveBeenCalledWith(owner, expect.any(Function));
    expect(repo.insert).toHaveBeenCalledWith(
      owner,
      sid,
      { ...input, capabilities: ['WEB_BLOCKING'] },
      now,
      tx,
    );
  });
  it('AC-DEV-10: never renames or debits another slot on an identical retry', async () => {
    const { repo, svc } = fixture();
    repo.installation.mockResolvedValue({ device, authSessionId: sid });
    await expect(svc.register(actor, input)).resolves.toEqual(device);
    expect(repo.activeCount).not.toHaveBeenCalled();
    expect(repo.bind).not.toHaveBeenCalled();
    expect(repo.insert).not.toHaveBeenCalled();
  });
  it.each([
    [{ ...device, revokedAt: now }, 'DEVICE_NOT_FOUND'],
    [{ ...device, platform: 'FIREFOX' }, 'CONFLICT'],
    [{ ...device, type: 'ANDROID' }, 'CONFLICT'],
  ])('does not overwrite removed or incompatible installations', async (existing, code) => {
    const { repo, svc } = fixture();
    repo.installation.mockResolvedValue({ device: existing, authSessionId: sid });
    await expect(svc.register(actor, input)).rejects.toMatchObject({ code });
    expect(repo.bind).not.toHaveBeenCalled();
  });
  it('reuses a nonrevoked installation after its old auth-session FK was cleared', async () => {
    const { repo, svc, tx } = fixture();
    repo.installation.mockResolvedValue({ device, authSessionId: null });
    await expect(svc.register(actor, input)).resolves.toEqual(device);
    expect(repo.bind).toHaveBeenCalledWith(owner, device, null, sid, now, tx);
    expect(repo.activeCount).not.toHaveBeenCalled();
  });
  it.each([live, undefined])('never supersedes a live or unverifiable binding', async (old) => {
    const { repo, svc } = fixture();
    repo.authSession.mockResolvedValueOnce(live).mockResolvedValueOnce(old);
    repo.installation.mockResolvedValue({ device, authSessionId: 'other-session' });
    await expect(svc.register(actor, input)).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(repo.bind).not.toHaveBeenCalled();
  });
  it.each([
    { ...live, revokedAt: now },
    { ...live, expiresAt: now },
  ])(
    'binds a new login only after the previous one is stale, without charging a slot',
    async (old) => {
      const { repo, svc, tx } = fixture();
      repo.authSession.mockResolvedValueOnce(live).mockResolvedValueOnce(old);
      repo.installation.mockResolvedValue({ device, authSessionId: 'previous' });
      await expect(svc.register(actor, input)).resolves.toEqual(device);
      expect(repo.bind).toHaveBeenCalledWith(owner, device, 'previous', sid, now, tx);
      expect(repo.activeCount).not.toHaveBeenCalled();
    },
  );
});

it('records Android build support without treating missing metadata as a change', async () => {
  const { repo, svc, tx } = fixture();
  const principal = { ...actor, clientType: 'ANDROID' } as const;
  const android = {
    ...input,
    type: 'ANDROID',
    platform: 'ANDROID',
    osVersion: 'Android 15',
  } as const;
  await svc.register(principal, android, true);
  expect(repo.insert).toHaveBeenCalledWith(
    owner,
    sid,
    { ...android, capabilities: ['APP_BLOCKING'] },
    now,
    tx,
  );
  const capable = {
    ...device,
    type: 'ANDROID',
    platform: 'ANDROID',
    capabilities: ['APP_BLOCKING'],
  };
  repo.installation.mockResolvedValue({ device: capable, authSessionId: sid });
  await svc.register(principal, android);
  expect(repo.setAndroidBlockingCapability).not.toHaveBeenCalled();
  await svc.register(principal, android, false);
  expect(repo.setAndroidBlockingCapability).toHaveBeenCalledWith(owner, capable, false, now, tx);
});
