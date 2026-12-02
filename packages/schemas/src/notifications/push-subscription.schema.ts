import { z } from 'zod';

const PUSH_HOSTS = new Set([
  'fcm.googleapis.com',
  'updates.push.services.mozilla.com',
  'web.push.apple.com',
]);
const isPushEndpoint = (value: string) => {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password) return false;
    if (PUSH_HOSTS.has(url.hostname)) return true;
    return url.hostname === 'notify.windows.com' || url.hostname.endsWith('.notify.windows.com');
  } catch {
    return false;
  }
};

export const CreatePushSubscriptionSchema = z.strictObject({
  endpoint: z
    .string()
    .trim()
    .max(2000)
    .refine(isPushEndpoint, { message: 'Unsupported push endpoint' }),
  keys: z.strictObject({
    p256dh: z.string().trim().min(20).max(200),
    auth: z.string().trim().min(8).max(200),
  }),
});

export type CreatePushSubscriptionInput = z.infer<typeof CreatePushSubscriptionSchema>;

export const PushSubscriptionCreatedSchema = z.object({ id: z.uuid() });
export type PushSubscriptionCreated = z.infer<typeof PushSubscriptionCreatedSchema>;

export const VapidPublicKeySchema = z.object({ key: z.string().min(1) });
export type VapidPublicKey = z.infer<typeof VapidPublicKeySchema>;
