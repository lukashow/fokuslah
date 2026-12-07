import { describe, expect, it, vi } from 'vitest';
import { DISTRACTION_TARGET_MAX } from '@fokuslah/shared';
import { FakeClock } from '../../../common/clock/clock';
import type {
  DistractionTargetsRepository,
  PresetRow,
  TargetRow,
} from '../distraction-targets.repository';
import { DistractionTargetsService } from '../distraction-targets.service';

const clock = new FakeClock(new Date('2026-01-01T00:00:00Z'));
const tx = {};
const row: TargetRow = {
  id: 'target',
  userId: 'owner',
  type: 'DOMAIN',
  value: 'example.com',
  category: 'OTHER',
  presetId: null,
  blockInFocusMode: true,
  blockUntilDailyGoal: false,
  createdAt: clock.now(),
  updatedAt: clock.now(),
};
const preset: PresetRow = {
  id: 'preset',
  key: 'sites',
  kind: 'DISTRACTION_SITES',
  items: ['existing.example.com'],
  category: 'SOCIAL_MEDIA',
  nameKey: 'p.sites',
  sortOrder: 0,
  isActive: true,
  createdAt: clock.now(),
  updatedAt: clock.now(),
};
function setup(enforcement = false) {
  const repo = {
    withOwnerLock: vi.fn((_owner: string, work: (cx: typeof tx) => Promise<unknown>) => work(tx)),
    list: vi.fn(async (): Promise<TargetRow[]> => []),
    activePreset: vi.fn(async (): Promise<PresetRow | undefined> => preset),
    insert: vi.fn(async (): Promise<TargetRow[]> => [row]),
    update: vi.fn(async (): Promise<TargetRow | undefined> => row),
    remove: vi.fn(async () => true),
    listActivePresets: vi.fn(async (): Promise<PresetRow[]> => [preset]),
  };
  return {
    repo,
    service: new DistractionTargetsService(
      repo as unknown as DistractionTargetsRepository,
      clock,
      {
        FEATURE_ENFORCEMENT: enforcement,
      },
      { changed: vi.fn() },
    ),
  };
}
describe('DistractionTargetsService', () => {
  it('normalizes on the service boundary, uses one owner transaction and its clock, omits owner IDs', async () => {
    const { service, repo } = setup();
    const result = await service.create(row.userId, {
      type: 'DOMAIN',
      value: 'https://www.example.com/path',
      category: 'OTHER',
    });
    expect(repo.withOwnerLock).toHaveBeenCalledWith(row.userId, expect.any(Function));
    expect(repo.list).toHaveBeenCalledWith(row.userId, tx);
    expect(repo.insert).toHaveBeenCalledWith(
      row.userId,
      [
        expect.objectContaining({
          value: row.value,
          createdAt: clock.now(),
          updatedAt: clock.now(),
        }),
      ],
      tx,
    );
    expect(result).not.toHaveProperty('userId');
  });
  it('rejects a preset containing even one malformed domain before any insertion', async () => {
    const { service, repo } = setup();
    repo.activePreset.mockResolvedValue({ ...preset, items: ['example.com', 'localhost'] });
    await expect(service.fromPreset(row.userId, preset.id)).rejects.toMatchObject({
      code: 'VALIDATION_FAILED',
    });
    expect(repo.insert).not.toHaveBeenCalled();
  });
  it('bulk-adds unique domains in one insert and skips existing targets', async () => {
    const { service, repo } = setup();
    repo.list.mockResolvedValue([row]);
    await service.createMany(row.userId, {
      targets: [
        { type: 'DOMAIN', value: 'https://www.example.com/path', category: 'OTHER' },
        { type: 'DOMAIN', value: 'news.example.org', category: 'NEWS' },
        { type: 'DOMAIN', value: 'news.example.org', category: 'NEWS' },
      ],
    });
    expect(repo.withOwnerLock).toHaveBeenCalledWith(row.userId, expect.any(Function));
    expect(repo.insert).toHaveBeenCalledTimes(1);
    expect(repo.insert).toHaveBeenCalledWith(
      row.userId,
      [
        {
          type: 'DOMAIN',
          value: 'example.org',
          category: 'NEWS',
          blockInFocusMode: undefined,
          blockUntilDailyGoal: undefined,
          createdAt: clock.now(),
          updatedAt: clock.now(),
        },
      ],
      tx,
    );
  });
  it('rejects duplicate or over-limit manual additions before insert', async () => {
    const { service, repo } = setup();
    const input = { type: 'DOMAIN' as const, value: 'news.example.com', category: 'NEWS' as const };
    repo.list.mockResolvedValue([row]);
    await expect(service.create('owner', input)).rejects.toMatchObject({
      code: 'DISTRACTION_TARGET_EXISTS',
    });
    repo.list.mockResolvedValue(Array.from({ length: DISTRACTION_TARGET_MAX }, () => row));
    await expect(service.create('owner', { ...input, value: 'example.net' })).rejects.toMatchObject(
      { code: 'DISTRACTION_TARGET_LIMIT' },
    );
    expect(repo.insert).not.toHaveBeenCalled();
  });
  it('copies trimmed unique app names with independent flags and falls back to OTHER when unspecified', async () => {
    const { service, repo } = setup();
    repo.activePreset.mockResolvedValue({
      ...preset,
      kind: 'DISTRACTING_APPS',
      items: [' Game ', 'Game'],
      category: null,
    });
    await service.fromPreset('owner', 'preset');
    expect(repo.insert).toHaveBeenCalledWith(
      'owner',
      [
        {
          presetId: 'preset',
          type: 'APP_NAME',
          category: 'OTHER',
          value: 'Game',
          createdAt: clock.now(),
          updatedAt: clock.now(),
        },
      ],
      tx,
    );
    repo.activePreset.mockResolvedValue({ ...preset, kind: 'ALLOWLIST_SITES' });
    await expect(service.fromPreset('owner', 'preset')).rejects.toMatchObject({
      code: 'PRESET_NOT_FOUND',
    });
  });
  it('never broadens the owner scope for listing, patching or deletion', async () => {
    const { service, repo } = setup();
    repo.list.mockResolvedValue([row]);
    const result = await service.list('owner');
    expect(repo.list).toHaveBeenCalledWith('owner');
    expect(result[0]).not.toHaveProperty('userId');
    const patch = {
      category: 'GAMING' as const,
      blockInFocusMode: false,
      blockUntilDailyGoal: true,
    };
    await service.update('owner', row.id, patch);
    expect(repo.update).toHaveBeenCalledWith('owner', row.id, patch, clock.now());
    await service.remove('owner', row.id);
    expect(repo.remove).toHaveBeenCalledWith('owner', row.id);
    repo.update.mockResolvedValue(undefined);
    repo.remove.mockResolvedValue(false);
    await expect(service.update('other', row.id, patch)).rejects.toMatchObject({
      code: 'DISTRACTION_TARGET_NOT_FOUND',
    });
    await expect(service.remove('other', row.id)).rejects.toMatchObject({
      code: 'DISTRACTION_TARGET_NOT_FOUND',
    });
  });
  it('permits an idempotent re-copy even when the owner already has 200 targets', async () => {
    const { service, repo } = setup();
    repo.list.mockResolvedValue(
      Array.from({ length: DISTRACTION_TARGET_MAX }, (_, i) =>
        i === 0 ? row : { ...row, type: 'APP_NAME', value: 'app' + i },
      ),
    );
    await expect(service.fromPreset(row.userId, preset.id)).resolves.toEqual([]);
    expect(repo.insert).not.toHaveBeenCalled();
  });
  it('validates an explicit Android kind against the server flag before accessing the global catalog', async () => {
    const disabled = setup();
    await expect(
      disabled.service.listActivePresets('ANDROID_SYSTEM_CRITICAL'),
    ).rejects.toMatchObject({ code: 'FEATURE_DISABLED' });
    expect(disabled.repo.listActivePresets).not.toHaveBeenCalled();
    const enabled = setup(true);
    await enabled.service.listActivePresets('ANDROID_SYSTEM_CRITICAL');
    expect(enabled.repo.listActivePresets).toHaveBeenCalledWith('ANDROID_SYSTEM_CRITICAL', true);
  });
});
