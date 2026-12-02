import { describe, expect, it, vi, beforeEach } from 'vitest';
import * as webpush from 'web-push';
import { WEB_PUSH_TTL_CRITICAL_SECONDS, WEB_PUSH_TTL_NORMAL_SECONDS } from '@fokuslah/shared';
import { FakeClock } from '../../../common/clock/clock';
import type { NotificationsRepository } from '../notifications.repository';
import { WebPushSender } from '../web-push.sender';

vi.mock('web-push', () => ({
  setVapidDetails: vi.fn(),
  sendNotification: vi.fn(),
}));

const NOW = new Date('2026-12-01T08:00:00.000Z');
const sendNotification = vi.mocked(webpush.sendNotification);

function build() {
  const repository = {
    listPushSubscriptions: vi.fn().mockResolvedValue([
      {
        id: 'sub-1',
        endpoint: 'https://push.example.test/1',
        p256dh: 'p'.repeat(30),
        auth: 'a'.repeat(20),
      },
    ]),
    recordPushSuccess: vi.fn().mockResolvedValue(undefined),
    recordPushFailure: vi.fn().mockResolvedValue(undefined),
    deletePushSubscriptionById: vi.fn().mockResolvedValue(undefined),
  };
  const sender = new WebPushSender(
    repository as unknown as NotificationsRepository,
    new FakeClock(NOW),
    {
      NODE_ENV: 'test',
      VAPID_PUBLIC_KEY: 'public-key',
      VAPID_PRIVATE_KEY: 'private-key',
      VAPID_SUBJECT: 'mailto:test@example.test',
    },
  );
  return { sender, repository };
}

const payload = { title: 'Title', body: 'Body', deepLink: '/analytics', tag: 'GOAL_ACHIEVED' };

describe('WebPushSender', () => {
  beforeEach(() => {
    sendNotification.mockReset();
    sendNotification.mockResolvedValue({} as never);
  });

  it('sends the NR-06 payload with the normal TTL and records success', async () => {
    const { sender, repository } = build();
    await expect(sender.send('user-1', 'WEB_PUSH', payload)).resolves.toBe(true);
    expect(sendNotification).toHaveBeenCalledWith(
      {
        endpoint: 'https://push.example.test/1',
        keys: { p256dh: 'p'.repeat(30), auth: 'a'.repeat(20) },
      },
      JSON.stringify(payload),
      { TTL: WEB_PUSH_TTL_NORMAL_SECONDS },
    );
    expect(repository.recordPushSuccess).toHaveBeenCalledWith('sub-1', NOW);
  });

  it('uses the critical TTL for critical notification types', async () => {
    const { sender } = build();
    await expect(
      sender.send('user-1', 'WEB_PUSH', { ...payload, tag: 'SESSION_HOST_LOST' }),
    ).resolves.toBe(true);
    expect(sendNotification).toHaveBeenCalledWith(expect.anything(), expect.anything(), {
      TTL: WEB_PUSH_TTL_CRITICAL_SECONDS,
    });
  });

  it.each([410, 404])('deletes a subscription that returns %i (AC-NTF-05)', async (statusCode) => {
    const { sender, repository } = build();
    sendNotification.mockRejectedValue({ statusCode });
    await expect(sender.send('user-1', 'WEB_PUSH', payload)).resolves.toBe(false);
    expect(repository.deletePushSubscriptionById).toHaveBeenCalledWith('sub-1');
    expect(repository.recordPushFailure).not.toHaveBeenCalled();
  });

  it('counts other delivery failures without deleting', async () => {
    const { sender, repository } = build();
    sendNotification.mockRejectedValue({ statusCode: 500 });
    await expect(sender.send('user-1', 'WEB_PUSH', payload)).resolves.toBe(false);
    expect(repository.recordPushFailure).toHaveBeenCalledWith('sub-1');
    expect(repository.deletePushSubscriptionById).not.toHaveBeenCalled();
  });

  it('ignores Android push in the web transport', async () => {
    const { sender, repository } = build();
    await expect(sender.send('user-1', 'ANDROID_PUSH', payload)).resolves.toBe(false);
    expect(repository.listPushSubscriptions).not.toHaveBeenCalled();
    expect(sendNotification).not.toHaveBeenCalled();
  });
});
