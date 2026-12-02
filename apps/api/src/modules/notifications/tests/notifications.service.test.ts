import type Redis from 'ioredis';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_PREFERENCES } from '@fokuslah/schemas';
import { FakeClock } from '../../../common/clock/clock';
import { parseEnv } from '../../../config/env';
import type { RealtimeEmitter } from '../../../infrastructure/realtime/realtime-emitter';
import type { NotificationEmailQueue } from '../email.queue';
import type { NotificationDeliveryStore } from '../notification-delivery.store';
import type { NotificationFocusState } from '../focus-state';
import type { PushSender } from '../push-sender';
import type { NotificationsRepository, NotificationRow } from '../notifications.repository';
import { NotificationsService } from '../notifications.service';

const NOW = new Date('2026-12-01T08:00:00.000Z');
const env = parseEnv({
  DATABASE_URL: 'postgresql://localhost/db',
  REDIS_URL: 'redis://localhost:6379',
  JWT_ACCESS_SECRET: 's'.repeat(32),
  NODE_ENV: 'test',
  WEB_APP_URL: 'https://app.example.test',
});

const recipient = {
  email: 'student@example.test',
  locale: 'en' as const,
  notificationSettings: DEFAULT_PREFERENCES.notificationSettings,
};

const row = (overrides: Partial<NotificationRow> = {}): NotificationRow =>
  ({
    id: '7f4f2f6e-2b2a-4c58-9f3d-3a1f2c5d6e7f',
    userId: 'user-1',
    type: 'GOAL_ACHIEVED',
    titleKey: 'notifications.goalAchieved.title',
    bodyKey: 'notifications.goalAchieved.body',
    params: { period: 'DAILY' },
    readAt: null,
    deliveredChannels: ['IN_APP'],
    dedupeKey: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  }) as NotificationRow;

function build(
  options: {
    dedupeHit?: boolean;
    inFocus?: boolean;
    throttled?: boolean;
    cachedUnread?: string | null;
    repoUnread?: number;
    dbDedupe?: boolean;
    notificationSettings?: typeof DEFAULT_PREFERENCES.notificationSettings;
  } = {},
) {
  const repository = {
    findRecipient: vi.fn().mockResolvedValue({
      ...recipient,
      notificationSettings: options.notificationSettings ?? recipient.notificationSettings,
    }),
    create: vi.fn().mockResolvedValue(options.dedupeHit || options.dbDedupe ? undefined : row()),
    unreadCount: vi.fn().mockResolvedValue(options.repoUnread ?? 0),
    markRead: vi.fn().mockResolvedValue(true),
    markAllRead: vi.fn().mockResolvedValue(1),
    list: vi.fn().mockResolvedValue({ items: [], total: 0 }),
    setDeliveredChannels: vi.fn().mockResolvedValue(undefined),
    findById: vi.fn().mockResolvedValue(undefined),
  };
  const emailQueue = { enqueue: vi.fn().mockResolvedValue(undefined) };
  const delivery = {
    isPushThrottled: vi.fn().mockResolvedValue(options.throttled ?? false),
    recordPushDelivery: vi.fn().mockResolvedValue(undefined),
    defer: vi.fn().mockResolvedValue(undefined),
    takeDeferred: vi.fn().mockResolvedValue([]),
  };
  const push = { send: vi.fn().mockResolvedValue(true) };
  const focus = { isInFocusInterval: vi.fn().mockResolvedValue(options.inFocus ?? false) };
  const realtime = { toUser: vi.fn() };
  const redis = {
    get: vi.fn().mockResolvedValue(options.cachedUnread ?? null),
    // SET ... NX returns null when the dedupe claim already exists.
    set: vi.fn().mockResolvedValue(options.dedupeHit ? null : 'OK'),
    del: vi.fn().mockResolvedValue(1),
  };
  const service = new NotificationsService(
    repository as unknown as NotificationsRepository,
    emailQueue as unknown as NotificationEmailQueue,
    delivery as unknown as NotificationDeliveryStore,
    push as unknown as PushSender,
    focus as unknown as NotificationFocusState,
    realtime as unknown as RealtimeEmitter,
    new FakeClock(NOW),
    env,
    redis as unknown as Redis,
  );
  return { service, repository, emailQueue, delivery, push, focus, realtime, redis };
}

describe('NotificationsService.notify', () => {
  it('sends a critical email with the localized link and stores no in-app record', async () => {
    const { service, repository, emailQueue, realtime } = build();

    await expect(
      service.notify({ userId: 'user-1', type: 'EMAIL_VERIFICATION', params: { token: 'abc' } }),
    ).resolves.toEqual({ created: false });

    expect(repository.create).not.toHaveBeenCalled();
    expect(realtime.toUser).not.toHaveBeenCalled();
    expect(emailQueue.enqueue).toHaveBeenCalledWith({
      userId: 'user-1',
      type: 'EMAIL_VERIFICATION',
      link: 'https://app.example.test/en/verify-email?token=abc',
    });
  });

  it('stops at a dedupe hit before delivering any channel (NR-02)', async () => {
    const { service, repository, emailQueue, push, realtime } = build({ dedupeHit: true });

    const result = await service.notify({
      userId: 'user-1',
      type: 'GOAL_ACHIEVED',
      params: { period: 'DAILY', periodStart: '2026-12-01' },
    });

    expect(result.created).toBe(false);
    expect(repository.create).not.toHaveBeenCalled();
    expect(emailQueue.enqueue).not.toHaveBeenCalled();
    expect(push.send).not.toHaveBeenCalled();
    expect(realtime.toUser).not.toHaveBeenCalled();
  });

  it('dedupes a push-only delivery even when IN_APP is disabled (NR-02)', async () => {
    const settings = {
      ...DEFAULT_PREFERENCES.notificationSettings,
      types: {
        ...DEFAULT_PREFERENCES.notificationSettings.types,
        GOAL_ACHIEVED: { IN_APP: false, WEB_PUSH: true, ANDROID_PUSH: true },
      },
    } as unknown as typeof DEFAULT_PREFERENCES.notificationSettings;

    const first = build({ notificationSettings: settings });
    await first.service.notify({
      userId: 'user-1',
      type: 'GOAL_ACHIEVED',
      params: { period: 'DAILY', periodStart: '2026-12-01' },
    });
    expect(first.repository.create).not.toHaveBeenCalled();
    expect(first.push.send).toHaveBeenCalledTimes(2);

    const duplicate = build({ notificationSettings: settings, dedupeHit: true });
    await duplicate.service.notify({
      userId: 'user-1',
      type: 'GOAL_ACHIEVED',
      params: { period: 'DAILY', periodStart: '2026-12-01' },
    });
    expect(duplicate.push.send).not.toHaveBeenCalled();
  });

  it('stops when the database unique index wins a race the claim missed (NR-02)', async () => {
    const { service, emailQueue, push, realtime } = build({ dbDedupe: true });

    const result = await service.notify({
      userId: 'user-1',
      type: 'GOAL_ACHIEVED',
      params: { period: 'DAILY', periodStart: '2026-12-01' },
    });

    expect(result.created).toBe(false);
    expect(emailQueue.enqueue).not.toHaveBeenCalled();
    expect(push.send).not.toHaveBeenCalled();
    expect(realtime.toUser).not.toHaveBeenCalled();
  });

  it('isolates a failed push channel and records only the delivered ones', async () => {
    const { service, repository, push } = build();
    (push.send as unknown as ReturnType<typeof vi.fn>).mockImplementation(
      (_userId: string, channel: string) =>
        channel === 'WEB_PUSH'
          ? Promise.reject(new Error('push service 410'))
          : Promise.resolve(true),
    );

    await expect(
      service.notify({
        userId: 'user-1',
        type: 'GOAL_ACHIEVED',
        params: { period: 'DAILY', periodStart: '2026-12-01' },
      }),
    ).resolves.toEqual({ created: true });
    expect(push.send).toHaveBeenCalledTimes(2);
    expect(repository.setDeliveredChannels).toHaveBeenCalledWith('user-1', row().id, [
      'IN_APP',
      'ANDROID_PUSH',
    ]);
  });

  it('does not record a channel or throttle when the transport declines', async () => {
    const { service, repository, delivery, push } = build();
    push.send.mockResolvedValue(false);
    await expect(
      service.notify({
        userId: 'user-1',
        type: 'GOAL_ACHIEVED',
        params: { period: 'DAILY', periodStart: '2026-12-01' },
      }),
    ).resolves.toEqual({ created: true });
    expect(repository.setDeliveredChannels).not.toHaveBeenCalled();
    expect(delivery.recordPushDelivery).not.toHaveBeenCalled();
  });

  it('delivers in-app immediately and defers push during a focus interval (NR-03)', async () => {
    const { service, repository, delivery, push, realtime } = build({ inFocus: true });

    await service.notify({
      userId: 'user-1',
      type: 'GOAL_ACHIEVED',
      params: { period: 'DAILY', periodStart: '2026-12-01' },
    });

    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        dedupeKey: 'GOAL_ACHIEVED:DAILY:2026-12-01',
        deliveredChannels: ['IN_APP'],
      }),
    );
    expect(realtime.toUser).toHaveBeenCalledWith(
      'user-1',
      'notification:created',
      expect.objectContaining({ createdAt: '2026-12-01T08:00:00.000Z' }),
    );
    expect(delivery.defer).toHaveBeenCalledWith('user-1', {
      type: 'GOAL_ACHIEVED',
      params: { period: 'DAILY', periodStart: '2026-12-01' },
      createdAt: NOW.getTime(),
      notificationId: '7f4f2f6e-2b2a-4c58-9f3d-3a1f2c5d6e7f',
    });
    expect(push.send).not.toHaveBeenCalled();
  });

  it('skips push once the throttle budget is exhausted but keeps the in-app record (AC-NTF-03)', async () => {
    const { service, repository, delivery, push } = build({ throttled: true });

    await service.notify({
      userId: 'user-1',
      type: 'GOAL_ACHIEVED',
      params: { period: 'DAILY', periodStart: '2026-12-01' },
    });

    expect(repository.create).toHaveBeenCalled();
    expect(delivery.isPushThrottled).toHaveBeenCalled();
    expect(push.send).not.toHaveBeenCalled();
    expect(delivery.recordPushDelivery).not.toHaveBeenCalled();
  });

  it('lets a critical type bypass DND and the throttle', async () => {
    const { service, delivery, push } = build({ inFocus: true, throttled: true });

    await service.notify({
      userId: 'user-1',
      type: 'SESSION_HOST_LOST',
      params: { sessionId: 'session-1' },
    });

    expect(delivery.defer).not.toHaveBeenCalled();
    expect(push.send).toHaveBeenCalledTimes(2);
    expect(delivery.recordPushDelivery).not.toHaveBeenCalled();
  });

  it('flushes deferred pushes in order and requeues the rest when throttled (FR-NTF-07)', async () => {
    const { service, delivery, push } = build();
    const deferred = [
      {
        type: 'GOAL_ACHIEVED' as const,
        params: { period: 'DAILY', periodStart: '2026-12-01' },
        createdAt: NOW.getTime() - 60_000,
        notificationId: 'row-1',
      },
      {
        type: 'GOAL_ACHIEVED' as const,
        params: { period: 'DAILY', periodStart: '2026-12-02' },
        createdAt: NOW.getTime() - 120_000,
        notificationId: 'row-2',
      },
    ];
    delivery.takeDeferred.mockResolvedValue(deferred);
    // First item fits the budget, the second finds it exhausted.
    delivery.isPushThrottled.mockResolvedValueOnce(false).mockResolvedValueOnce(true);

    await service.flushDeferred('user-1');

    expect(push.send).toHaveBeenCalledTimes(2); // one delivery, both push channels
    expect(delivery.recordPushDelivery).toHaveBeenCalledTimes(1);
    // The remaining item keeps its row link so the later flush can still update it.
    expect(delivery.defer).toHaveBeenCalledWith('user-1', deferred[1]);
  });

  it('returns the cached unread count and refreshes it when missing (FR-NTF-06)', async () => {
    expect(await build({ cachedUnread: '7' }).service.unreadCount('user-1')).toBe(7);

    const { service, repository, redis } = build({ repoUnread: 3 });
    expect(await service.unreadCount('user-1')).toBe(3);
    expect(repository.unreadCount).toHaveBeenCalledWith('user-1');
    expect(redis.set).toHaveBeenCalledWith('fokuslah:notif:unread:user-1', 3, 'EX', 60);
  });
});
