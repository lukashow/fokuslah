import type Redis from 'ioredis';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_PREFERENCES } from '@fokuslah/schemas';
import { LOCALES } from '@fokuslah/shared';
import { FakeClock } from '../../../common/clock/clock';
import { parseEnv } from '../../../config/env';
import type { RealtimeEmitter } from '../../../infrastructure/realtime/realtime-emitter';
import type { NotificationEmailQueue } from '../email.queue';
import type { NotificationDeliveryStore } from '../notification-delivery.store';
import type { NotificationFocusState } from '../focus-state';
import type { PushPayload, PushSender } from '../push-sender';
import type { NotificationsRepository } from '../notifications.repository';
import { NotificationsService } from '../notifications.service';
import { PUSH_TEXTS } from '../push-text';

const env = parseEnv({
  DATABASE_URL: 'postgresql://localhost/db',
  REDIS_URL: 'redis://localhost:6379',
  JWT_ACCESS_SECRET: 's'.repeat(32),
  NODE_ENV: 'test',
  WEB_APP_URL: 'https://app.example.test',
});

function build(locale: 'en' | 'ms' | 'zh-CN' = 'en') {
  const repository = {
    findRecipient: vi.fn().mockResolvedValue({
      email: 'student@example.test',
      locale,
      notificationSettings: DEFAULT_PREFERENCES.notificationSettings,
    }),
    create: vi.fn().mockResolvedValue({
      id: '7f4f2f6e-2b2a-4c58-9f3d-3a1f2c5d6e7f',
      userId: 'user-1',
      type: 'GOAL_ACHIEVED',
      titleKey: 'notifications.goalAchieved.title',
      bodyKey: 'notifications.goalAchieved.body',
      params: {},
      readAt: null,
      deliveredChannels: ['IN_APP'],
      dedupeKey: null,
      createdAt: new Date('2026-12-01T08:00:00.000Z'),
      updatedAt: new Date('2026-12-01T08:00:00.000Z'),
    }),
    setDeliveredChannels: vi.fn().mockResolvedValue(undefined),
    findById: vi.fn().mockResolvedValue(undefined),
  };
  const emailQueue = { enqueue: vi.fn().mockResolvedValue(undefined) };
  const delivery = {
    isPushThrottled: vi.fn().mockResolvedValue(false),
    recordPushDelivery: vi.fn().mockResolvedValue(undefined),
    defer: vi.fn().mockResolvedValue(undefined),
  };
  const push = { send: vi.fn().mockResolvedValue(undefined) };
  const service = new NotificationsService(
    repository as unknown as NotificationsRepository,
    emailQueue as unknown as NotificationEmailQueue,
    delivery as unknown as NotificationDeliveryStore,
    push as unknown as PushSender,
    { isInFocusInterval: vi.fn().mockResolvedValue(false) } as unknown as NotificationFocusState,
    { toUser: vi.fn() } as unknown as RealtimeEmitter,
    new FakeClock(new Date('2026-12-01T08:00:00.000Z')),
    env,
    { set: vi.fn().mockResolvedValue('OK'), del: vi.fn() } as unknown as Redis,
  );
  return { service, push, emailQueue };
}

const pushed = (push: { send: unknown }): PushPayload[] =>
  (push.send as unknown as { mock: { calls: [string, string, PushPayload][] } }).mock.calls.map(
    (call) => call[2],
  );

describe('notification payload privacy (NR-06, AC-NTF-07)', () => {
  it('sends a push payload with only copied copy, deep link and tag', async () => {
    const { service, push } = build();

    await service.notify({
      userId: 'user-1',
      type: 'GOAL_ACHIEVED',
      // Extra params a future caller might add; none of them may reach the payload.
      params: {
        period: 'DAILY',
        periodStart: '2026-12-01',
        taskTitle: 'Secret math homework',
        productiveMinutes: 95,
      },
    });

    const payloads = pushed(push);
    expect(payloads).toHaveLength(2);
    for (const payload of payloads) {
      expect(payload).toEqual({
        title: 'Goal achieved',
        body: 'You reached your focus goal. Keep the streak going.',
        deepLink: '/analytics',
        tag: 'GOAL_ACHIEVED',
      });
      expect(JSON.stringify(payload)).not.toContain('Secret math homework');
      expect(JSON.stringify(payload)).not.toContain('95');
    }
  });

  it('never puts notification params in the email job', async () => {
    const { service, emailQueue } = build('ms');

    await service.notify({
      userId: 'user-1',
      type: 'PASSWORD_RESET',
      params: { token: 'reset-token-abc', taskTitle: 'Secret math homework' },
    });

    expect(emailQueue.enqueue).toHaveBeenCalledWith({
      userId: 'user-1',
      type: 'PASSWORD_RESET',
      link: 'https://app.example.test/ms/reset-password?token=reset-token-abc',
    });
    expect(JSON.stringify(emailQueue.enqueue.mock.calls)).not.toContain('Secret math homework');
  });

  it('has localized copy for every push type and locale', () => {
    for (const [type, locales] of Object.entries(PUSH_TEXTS)) {
      for (const locale of LOCALES) {
        expect(locales[locale], `${type}/${locale}`).toMatchObject({
          title: expect.any(String),
          body: expect.any(String),
        });
      }
    }
  });

  it('matches the payload builder snapshot', async () => {
    const { service, push } = build();
    await service.notify({
      userId: 'user-1',
      type: 'SESSION_HOST_LOST',
      params: { sessionId: 'session-1' },
    });
    expect(pushed(push)).toMatchSnapshot();
  });
});
