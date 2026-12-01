import { describe, expect, it } from 'vitest';
import { AuthMailer } from '../auth-mailer.service';
import { parseEnv } from '../../../config/env';

const env = (extra: Record<string, string> = {}) =>
  parseEnv({
    DATABASE_URL: 'postgresql://localhost/db',
    REDIS_URL: 'redis://localhost:6379',
    JWT_ACCESS_SECRET: 'm'.repeat(32),
    ...extra,
  });

describe('AuthMailer', () => {
  it('sends localized verification email with the link', async () => {
    const sent: unknown[] = [];
    const mailer = new AuthMailer(env());
    // Inject a fake transport instead of opening SMTP in unit tests.
    (mailer as unknown as { transport: { sendMail: (m: unknown) => Promise<void> } }).transport = {
      sendMail: async (m) => {
        sent.push(m);
      },
    };
    await mailer.send({
      type: 'EMAIL_VERIFICATION',
      to: 'user@example.com',
      locale: 'ms',
      link: 'http://localhost:3000/ms/verify-email?token=abc',
    });
    expect(sent[0]).toMatchObject({
      to: 'user@example.com',
      subject: 'Sahkan emel anda',
    });
    expect(JSON.stringify(sent[0])).toContain('http://localhost:3000/ms/verify-email?token=abc');
  });

  it('does nothing without SMTP and never throws on delivery failure', async () => {
    const mailer = new AuthMailer(env());
    (mailer as unknown as { transport?: unknown }).transport = undefined;
    await expect(
      mailer.send({ type: 'PASSWORD_CHANGED', to: 'user@example.com', locale: 'en' }),
    ).resolves.toBeUndefined();
    (mailer as unknown as { transport: unknown }).transport = {
      sendMail: async () => {
        throw new Error('boom');
      },
    };
    await expect(
      mailer.send({ type: 'PASSWORD_CHANGED', to: 'user@example.com', locale: 'zh-CN' }),
    ).resolves.toBeUndefined();
  });
});
