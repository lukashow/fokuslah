import { describe, expect, it, vi } from 'vitest';
import { parseEnv } from '../../../config/env';
import { NotificationEmailService } from '../email.service';

const envWith = (smtp: boolean) =>
  parseEnv({
    DATABASE_URL: 'postgresql://localhost/db',
    REDIS_URL: 'redis://localhost:6379',
    JWT_ACCESS_SECRET: 's'.repeat(32),
    NODE_ENV: 'test',
    ...(smtp
      ? { SMTP_URL: 'smtp://localhost:1025', MAIL_FROM: 'Fokuslah! <no-reply@fokuslah.local>' }
      : {}),
  });

function serviceWith(transport: { sendMail: ReturnType<typeof vi.fn> } | undefined) {
  const service = new NotificationEmailService(envWith(Boolean(transport)));
  if (transport) {
    (service as unknown as { transport: typeof transport }).transport = transport;
  }
  return service;
}

describe('NotificationEmailService', () => {
  it('sends the localized template with the configured sender', async () => {
    const sendMail = vi.fn().mockResolvedValue(undefined);
    const service = serviceWith({ sendMail });

    await service.send({
      to: 'student@example.test',
      locale: 'ms',
      type: 'EMAIL_VERIFICATION',
      link: 'https://app.example.test/ms/verify-email?token=abc',
    });

    expect(sendMail).toHaveBeenCalledTimes(1);
    const mail = sendMail.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(mail).toMatchObject({
      from: 'Fokuslah! <no-reply@fokuslah.local>',
      to: 'student@example.test',
      subject: 'Sahkan emel anda',
    });
    expect(String(mail.html)).toContain('https://app.example.test/ms/verify-email?token=abc');
    // Only the template's own copy and the link; no notification params leak in.
    expect(String(mail.html)).not.toContain('taskTitle');
    expect(String(mail.text)).not.toContain('taskTitle');
  });

  it('skips delivery without SMTP instead of throwing', async () => {
    const service = serviceWith(undefined);
    await expect(
      service.send({ to: 'student@example.test', locale: 'en', type: 'PASSWORD_CHANGED' }),
    ).resolves.toBeUndefined();
  });
});
