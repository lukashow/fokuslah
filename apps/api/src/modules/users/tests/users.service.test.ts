import { describe, expect, it, vi } from 'vitest';
import { CONSENT_VERSION } from '@fokuslah/shared';
import { DEFAULT_PREFERENCES } from '@fokuslah/schemas';
import { FakeClock } from '../../../common/clock/clock';
import { parseEnv } from '../../../config/env';
import type { RealtimeEmitter } from '../../../infrastructure/realtime/realtime-emitter';
import type { AuthService } from '../../auth/auth.service';
import type { NotificationsService } from '../../notifications/notifications.service';
import type { UsersRepository } from '../users.repository';
import { UsersService } from '../users.service';

const NOW = new Date('2026-12-01T08:00:00.000Z');
const env = parseEnv({
  DATABASE_URL: 'postgresql://localhost/db',
  REDIS_URL: 'redis://localhost:6379',
  JWT_ACCESS_SECRET: 's'.repeat(32),
  NODE_ENV: 'test',
});

const preferences = {
  ...DEFAULT_PREFERENCES,
  userId: 'user-1',
  locale: 'en' as const,
  timezone: 'Asia/Kuala_Lumpur',
  weekStartsOn: 'MONDAY' as const,
  theme: 'SYSTEM' as const,
};

function build(options: { productiveSeconds?: number; achievementCreated?: boolean } = {}) {
  const repository = {
    clearConsent: vi.fn().mockResolvedValue(undefined),
    updatePreferences: vi.fn(),
    replaceGoals: vi.fn().mockResolvedValue(undefined),
    findPreferences: vi.fn().mockResolvedValue(preferences),
    sumProductiveSeconds: vi.fn().mockResolvedValue(options.productiveSeconds ?? 0),
    createAchievement: vi
      .fn()
      .mockResolvedValue(options.achievementCreated === false ? undefined : { id: 'a1' }),
    listGoals: vi.fn().mockResolvedValue([]),
  };
  const notifications = { notify: vi.fn().mockResolvedValue({ created: true }) };
  const realtime = { toUser: vi.fn(), cancelScreenConsent: vi.fn() };
  const service = new UsersService(
    repository as unknown as UsersRepository,
    {} as AuthService,
    notifications as unknown as NotificationsService,
    realtime as unknown as RealtimeEmitter,
    new FakeClock(NOW),
    env,
    { changed: vi.fn() },
  );
  return { service, repository, notifications, realtime };
}

describe('UsersService.preferences', () => {
  it('a concurrent unrelated PATCH cannot restore revoked nudges or change enrichment consent', async () => {
    const { service, repository, realtime } = build();
    const before = {
      ...preferences,
      browserNudgesEnabled: true,
      monitoringConsentAt: null,
    };
    // Both requests already read the opt-in before either write was issued.
    repository.findPreferences.mockResolvedValue(before);
    let stored = { ...before };
    repository.updatePreferences.mockImplementation((_owner, columns) => {
      stored = { ...stored, ...columns };
      return Promise.resolve(stored);
    });
    await Promise.all([
      service.updatePreferences('user-1', { browserNudgesEnabled: false }),
      service.updatePreferences('user-1', { theme: 'DARK' }),
    ]);
    expect(repository.updatePreferences.mock.calls).toEqual([
      ['user-1', { browserNudgesEnabled: false }],
      ['user-1', { theme: 'DARK' }],
    ]);
    expect(stored.browserNudgesEnabled).toBe(false);
    expect(realtime.toUser).toHaveBeenCalledWith('user-1', 'user:updated', {
      changed: ['preferences'],
    });
    expect(repository.clearConsent).not.toHaveBeenCalled();
  });
  it('clearing SCREEN_MONITORING invalidates the screen consent channel', async () => {
    const { service, repository, realtime } = build();
    await service.clearConsent('user-1', 'SCREEN_MONITORING');
    expect(repository.clearConsent).toHaveBeenCalledWith('user-1', 'SCREEN_MONITORING');
    expect(realtime.cancelScreenConsent).toHaveBeenCalledWith('user-1');
  });
  it.each([
    [null, null],
    ['retired-version', null],
    [CONSENT_VERSION, NOW],
  ])('publishes only current SCREEN consent (version %s)', async (version, expected) => {
    const { service, repository } = build();
    repository.findPreferences.mockResolvedValue({
      ...preferences,
      screenConsentVersion: version,
      screenConsentAt: NOW,
    });
    expect((await service.preferences('user-1')).screenConsentAt).toEqual(expected);
  });

  it.each([
    [null, null],
    ['retired-version', null],
    [CONSENT_VERSION, NOW],
  ])(
    'AC-SCR-15: only current separate enrichment disclosure counts (%s)',
    async (version, expected) => {
      const { service, repository } = build();
      repository.findPreferences.mockResolvedValue({
        ...preferences,
        screenConsentVersion: CONSENT_VERSION,
        screenConsentAt: NOW,
        browserEnrichmentConsentVersion: version,
        browserEnrichmentConsentAt: NOW,
      });
      expect((await service.preferences('user-1')).browserEnrichmentConsentAt).toEqual(expected);
    },
  );

  it('backfills background scene and adjustments for older ambience rows', async () => {
    const { service, repository } = build();
    repository.findPreferences.mockResolvedValue({
      ...preferences,
      ambience: {
        musicAssetId: null,
        musicVolume: 50,
        streamVolume: 50,
        backgroundAssetId: null,
        backgroundYoutubeUrl: null,
      },
    } as unknown as typeof preferences);
    const result = await service.preferences('user-1');
    expect(result.ambience.backgroundScene).toBe('NONE');
    expect(result.ambience.backgroundSettings).toEqual(
      DEFAULT_PREFERENCES.ambience.backgroundSettings,
    );
  });

  it('infers the YouTube scene for legacy rows that stored a link without a scene', async () => {
    const { service, repository } = build();
    repository.findPreferences.mockResolvedValue({
      ...preferences,
      ambience: {
        musicAssetId: null,
        musicVolume: 50,
        streamVolume: 50,
        backgroundAssetId: null,
        backgroundYoutubeUrl: 'dQw4w9WgXcQ',
      },
    } as unknown as typeof preferences);
    expect((await service.preferences('user-1')).ambience.backgroundScene).toBe('YOUTUBE');
  });

  it('merges a partial background adjustment without dropping the scene', async () => {
    const { service, repository } = build();
    repository.findPreferences.mockResolvedValue({ ...preferences, monitoringConsentAt: null });
    repository.updatePreferences.mockImplementation((_owner, columns) =>
      Promise.resolve({ ...preferences, monitoringConsentAt: null, ...columns }),
    );
    const result = await service.updatePreferences('user-1', {
      ambience: { backgroundSettings: { blur: 8 } },
    });
    expect(result.ambience.backgroundScene).toBe('NONE');
    expect(result.ambience.backgroundSettings).toEqual({
      ...DEFAULT_PREFERENCES.ambience.backgroundSettings,
      blur: 8,
    });
  });
});

describe('UsersService.replaceGoals', () => {
  it('creates the achievement and one notification when the new target is already met (BR-GOAL-05)', async () => {
    const { service, repository, notifications, realtime } = build({ productiveSeconds: 7200 });

    await service.replaceGoals('user-1', { daily: 60, weekly: null, monthly: null });

    expect(repository.replaceGoals).toHaveBeenCalledWith('user-1', {
      daily: 60,
      weekly: null,
      monthly: null,
    });
    // 120 productive minutes today ≥ 60 → achievement for the local day.
    expect(repository.createAchievement).toHaveBeenCalledWith(
      expect.objectContaining({ period: 'DAILY', periodStart: '2026-12-01', targetMinutes: 60 }),
    );
    expect(notifications.notify).toHaveBeenCalledWith({
      userId: 'user-1',
      type: 'GOAL_ACHIEVED',
      params: { period: 'DAILY', periodStart: '2026-12-01' },
    });
    expect(realtime.toUser).toHaveBeenCalledWith('user-1', 'user:updated', { changed: ['goals'] });
  });

  it('does not re-notify when the achievement already exists (achievements are never revoked)', async () => {
    const { service, notifications } = build({
      productiveSeconds: 7200,
      achievementCreated: false,
    });

    await service.replaceGoals('user-1', { daily: 60, weekly: null, monthly: null });
    expect(notifications.notify).not.toHaveBeenCalled();
  });

  it('does nothing when progress is below the new target', async () => {
    const { service, repository, notifications } = build({ productiveSeconds: 600 });

    await service.replaceGoals('user-1', { daily: 60, weekly: null, monthly: null });
    expect(repository.createAchievement).not.toHaveBeenCalled();
    expect(notifications.notify).not.toHaveBeenCalled();
  });
});
