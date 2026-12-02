import { z } from 'zod';

export const CreatePushSubscriptionSchema = z.strictObject({
  endpoint: z.url().max(2000),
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
