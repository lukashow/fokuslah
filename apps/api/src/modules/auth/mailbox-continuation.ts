import { z } from 'zod';
import type Redis from 'ioredis';
import { AUTH_FIREBASE_REAUTH_SECONDS, AUTH_RESEND_COOLDOWN_SECONDS } from '@fokuslah/shared';
import { FirebaseLinkMethodSchema } from '@fokuslah/schemas';
import { hashToken } from './auth-token.service';

export const mailboxBrowserCookie = 'fk_mailbox_browser';
export const mailboxBrowserScope = '/api/v1/auth/firebase/mailbox';
export const mailboxOpaque = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const proofSchema = z.strictObject({
  userId: z.uuid(),
  uid: z.string().min(1),
  email: z.email(),
  method: FirebaseLinkMethodSchema,
  subject: z.string().min(1),
  authenticatedAt: z.number().int().nonnegative(),
});
export type MailboxContinuation = z.infer<typeof proofSchema>;

function key(stage: 'requested' | 'confirmed', confirmationHash: string, browser: string) {
  return (
    'fokuslah:mailbox-resume:' +
    stage +
    ':' +
    hashToken(JSON.stringify([confirmationHash, browser]))
  );
}

export async function bindMailboxRequest(redis: Pick<Redis, 'set'>, hash: string, browser: string) {
  await redis.set(key('requested', hash, browser), '1', 'EX', AUTH_FIREBASE_REAUTH_SECONDS);
}

export async function promoteMailboxRequest(
  redis: Pick<Redis, 'getdel' | 'set'>,
  hash: string,
  browser: string,
  proof: MailboxContinuation,
) {
  if ((await redis.getdel(key('requested', hash, browser))) !== '1') return;
  await redis.set(
    key('confirmed', hash, browser),
    JSON.stringify(proof),
    'EX',
    AUTH_RESEND_COOLDOWN_SECONDS,
  );
}

export async function redeemMailboxRequest(
  redis: Pick<Redis, 'getdel'>,
  hash: string,
  browser: string,
): Promise<MailboxContinuation | undefined> {
  const raw = await redis.getdel(key('confirmed', hash, browser));
  if (!raw) return undefined;
  try {
    const parsed = proofSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}
