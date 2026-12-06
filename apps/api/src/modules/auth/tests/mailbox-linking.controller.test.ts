import type { Request, Response } from 'express';
import type Redis from 'ioredis';
import { describe, expect, it, vi } from 'vitest';
import { FakeClock } from '../../../common/clock/clock';
import { parseEnv } from '../../../config/env';
import type { MailboxChallengeService } from '../mailbox-challenge.service';
import { MailboxLinkingController } from '../mailbox-linking.controller';

const env = parseEnv({
  DATABASE_URL: 'postgresql://localhost/db',
  REDIS_URL: 'redis://localhost:6379',
  JWT_ACCESS_SECRET: 's'.repeat(32),
  NODE_ENV: 'test',
  WEB_APP_URL: 'http://localhost:3000',
  MAILBOX_GOOGLE_CLIENT_ID: 'test-client',
  MAILBOX_GOOGLE_CLIENT_SECRET: 'test-secret',
});

function fixture(origin = env.WEB_APP_URL) {
  const confirmSocial = vi.fn().mockResolvedValue(undefined);
  const issue = vi.fn().mockResolvedValue(undefined);
  const requirePasswordSetup = vi.fn();
  const set = vi.fn().mockResolvedValue('OK');
  const controller = new MailboxLinkingController(
    env,
    { set } as unknown as Redis,
    { confirmSocial, issue, requirePasswordSetup } as unknown as MailboxChallengeService,
    new FakeClock(),
  );
  const cookie = vi.fn();
  const redirect = vi.fn();
  const response = { cookie, redirect } as unknown as Response;
  const request = { get: () => origin, headers: { 'x-client-type': 'WEB' } } as unknown as Request;
  return {
    controller,
    confirmSocial,
    issue,
    requirePasswordSetup,
    set,
    request,
    response,
    cookie,
    redirect,
  };
}

describe('mailbox linking routes', () => {
  it('returns a neutral start response without awaiting SMTP', async () => {
    const f = fixture();
    f.issue.mockReturnValue(new Promise<void>(() => {}));
    await expect(
      f.controller.start(f.request, f.response, {
        method: 'password',
        email: 'owner@example.test',
      }),
    ).resolves.toEqual({});
    expect(f.requirePasswordSetup).toHaveBeenCalledOnce();
    expect(f.issue).toHaveBeenCalledExactlyOnceWith(
      { method: 'password', email: 'owner@example.test' },
      expect.any(String),
    );
  });
  it('starts Google with a first-party callback and a scoped, HTTP-only browser binding', async () => {
    const f = fixture();
    const result = await f.controller.start(f.request, f.response, { method: 'google.com' });
    const authorization = new URL(result.authorizeUrl ?? '');
    expect(authorization.searchParams.get('redirect_uri')).toBe(
      'http://localhost:3000/api/v1/auth/firebase/mailbox/callback/google',
    );
    expect(f.cookie).toHaveBeenCalledWith('fk_mailbox_browser', expect.any(String), {
      httpOnly: true,
      sameSite: 'lax',
      secure: false,
      path: '/api/v1/auth/firebase/mailbox',
      maxAge: 300_000,
    });
  });

  it('rejects cross-origin completion before claiming a confirmation', async () => {
    const f = fixture('https://other.example.test');
    await expect(
      f.controller.completeSocial(f.request, {
        method: 'github.com',
        confirmation: 'A'.repeat(43),
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(f.confirmSocial).not.toHaveBeenCalled();
  });

  it('redirects an unbound callback without forwarding provider query values', async () => {
    const f = fixture();
    const request = { query: { state: 'A'.repeat(43), code: 'secret-code' } } as unknown as Request;
    await f.controller.callback('google', request, f.response);
    expect(f.redirect).toHaveBeenCalledWith(
      303,
      'http://localhost:3000/en/auth/action?mode=mailboxCancelled',
    );
    expect(f.issue).not.toHaveBeenCalled();
  });
});
