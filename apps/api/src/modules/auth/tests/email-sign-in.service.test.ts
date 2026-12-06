import type Redis from 'ioredis';
import { expect, it, vi } from 'vitest';
import { FakeClock } from '../../../common/clock/clock';
import { parseEnv } from '../../../config/env';
import type { NotificationEmailService } from '../../notifications/email.service';
import type { AuthRepository } from '../auth.repository';
import { EmailSignInService } from '../email-sign-in.service';

function fixture() {
  const values = new Map<string, string>();
  const redis = {
    set: vi.fn(async (key: string, value: string, _ex: string, _ttl: number, nx?: string) => {
      if (nx && values.has(key)) return null;
      values.set(key, value);
      return 'OK';
    }),
    getdel: vi.fn(async (key: string) => {
      const value = values.get(key);
      values.delete(key);
      return value ?? null;
    }),
  } as unknown as Redis;
  const env = parseEnv({
    NODE_ENV: 'test',
    DATABASE_URL: 'postgres://localhost/test',
    REDIS_URL: 'redis://localhost',
    JWT_ACCESS_SECRET: 's'.repeat(32),
    FEATURE_FIREBASE_AUTH: 'true',
    FEATURE_FIREBASE_EMAIL_SIGN_IN: 'true',
    FIREBASE_AUTH_PROJECT_ID: 'test-project',
    FIREBASE_AUTH_SERVICE_ACCOUNT_JSON_BASE64: 'fixture',
  });
  const owner = {
    id: '0d57ffb2-e930-4fc5-a70f-a924a9affaa4',
    email: 'test@example.test',
    firebaseUid: 'uid',
    status: 'ACTIVE',
    role: 'USER',
    deletionRequestedAt: null,
    emailVerifiedAt: new Date(),
    firebaseApprovedMethods: { 'google.com': 'google-subject' },
  };
  const findUserByEmail = vi.fn().mockResolvedValue(owner);
  const sendEmailSignIn = vi.fn();
  const clock = new FakeClock();
  const service = new EmailSignInService(
    redis,
    env,
    { findUserByEmail, userLocale: () => 'en' } as unknown as AuthRepository,
    { sendEmailSignIn } as unknown as NotificationEmailService,
    clock,
  );
  return { service, sendEmailSignIn, owner, findUserByEmail, clock, values };
}

it('sends a distinct sign-in proof to an existing verified Google account, bound to the initiating browser', async () => {
  const f = fixture();
  await f.service.request(' TEST@EXAMPLE.TEST ', 'same');
  expect(f.sendEmailSignIn).toHaveBeenCalledExactlyOnceWith({
    verifiedMailbox: f.owner.email,
    locale: 'en',
    confirmation: expect.any(String),
  });
  const token = f.sendEmailSignIn.mock.calls[0]?.[0].confirmation as string;
  expect([...f.values].flat().join(' ')).not.toContain(token);
  await expect(f.service.redeem(token, 'other')).rejects.toMatchObject({
    code: 'AUTH_TOKEN_INVALID',
  });
  await expect(f.service.redeem(token, 'same')).resolves.toMatchObject({ userId: f.owner.id });
  await expect(f.service.redeem(token, 'same')).rejects.toMatchObject({
    code: 'AUTH_TOKEN_INVALID',
  });
});

it('does not send to a privileged account or disclose whether the address exists', async () => {
  const f = fixture();
  f.findUserByEmail.mockResolvedValueOnce({ ...f.owner, role: 'ADMIN' });
  await expect(f.service.request(f.owner.email, 'same')).resolves.toBeUndefined();
  expect(f.sendEmailSignIn).not.toHaveBeenCalled();
});

it('rejects expired proofs even when the storage record still exists', async () => {
  const f = fixture();
  await f.service.request(f.owner.email, 'same');
  const token = f.sendEmailSignIn.mock.calls[0]?.[0].confirmation as string;
  f.clock.advance(300_000);
  await expect(f.service.redeem(token, 'same')).rejects.toMatchObject({
    code: 'AUTH_TOKEN_INVALID',
  });
});
