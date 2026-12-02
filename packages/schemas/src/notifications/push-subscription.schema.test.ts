import { describe, expect, it } from 'vitest';
import { CreatePushSubscriptionSchema } from './push-subscription.schema';

const keys = { p256dh: 'p'.repeat(30), auth: 'a'.repeat(20) };

describe('CreatePushSubscriptionSchema', () => {
  it.each([
    'https://fcm.googleapis.com/fcm/send/abc',
    'https://updates.push.services.mozilla.com/wpush/v2/abc',
    'https://web.push.apple.com/abc',
    'https://wns2-par02p.notify.windows.com/w/?token=abc',
  ])('accepts a known push service: %s', (endpoint) => {
    expect(CreatePushSubscriptionSchema.safeParse({ endpoint, keys }).success).toBe(true);
  });

  it.each([
    'http://fcm.googleapis.com/fcm/send/abc',
    'https://127.0.0.1/push',
    'https://10.0.0.5/push',
    'https://internal.example/push',
    'https://fcm.googleapis.com.evil.test/push',
    'not-a-url',
  ])('rejects an arbitrary or private endpoint: %s', (endpoint) => {
    expect(CreatePushSubscriptionSchema.safeParse({ endpoint, keys }).success).toBe(false);
  });
});
