import { generateKeyPairSync, sign } from 'node:crypto';
import type Redis from 'ioredis';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { beginMailboxOAuth, finishMailboxOAuth } from '../mailbox-oauth';

const now = new Date('2026-12-07T00:00:00Z');
const browser = 'a'.repeat(43);
const client = { id: 'test-client', secret: 'test-secret' };
const callback = 'http://localhost:3000/api/v1/auth/mailbox/callback/google';
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'test', alg: 'RS256', use: 'sig' };
const encode = (data: unknown) => Buffer.from(JSON.stringify(data)).toString('base64url');
function jwt(claims: object) {
  const data = encode({ alg: 'RS256', kid: 'test' }) + '.' + encode(claims);
  return data + '.' + sign('RSA-SHA256', Buffer.from(data), privateKey).toString('base64url');
}

afterEach(() => vi.unstubAllGlobals());
async function setup(method: 'google.com' | 'github.com' = 'google.com') {
  const values = new Map<string, string>();
  const mockRedis = {
    set: vi.fn(async (key: string, value: string) => {
      values.set(key, value);
      return 'OK';
    }),
    getdel: vi.fn(async (key: string) => {
      const value = values.get(key);
      values.delete(key);
      return value ?? null;
    }),
  };
  const redis = mockRedis as unknown as Pick<Redis, 'set' | 'getdel'>;
  const url = new URL(await beginMailboxOAuth(redis, method, browser, client.id, callback));
  const input = { method, state: url.searchParams.get('state') ?? '', browser, code: 'code' };
  return { redis, url, input };
}

describe('mailbox OAuth callback proof', () => {
  it.each([true, false])(
    'uses only the authenticated GitHub subject and verified primary email (%s)',
    async (verified) => {
      const { redis, url, input } = await setup('github.com');
      expect(url.searchParams.get('scope')).toBe('user:email');
      const call = vi
        .fn()
        .mockResolvedValueOnce(Response.json({ access_token: 'test-token' }))
        .mockResolvedValueOnce(Response.json({ id: 12345 }))
        .mockResolvedValueOnce(
          Response.json([
            { email: 'secondary@example.test', verified: true, primary: false },
            { email: 'Owner@example.test', verified, primary: true },
          ]),
        );
      vi.stubGlobal('fetch', call);
      await expect(finishMailboxOAuth(redis, input, client, callback, now)).resolves.toEqual(
        verified
          ? { email: 'owner@example.test', subject: '12345', method: 'github.com' }
          : undefined,
      );
      expect(call.mock.calls.map(([url]) => url)).toEqual([
        'https://github.com/login/oauth/access_token',
        'https://api.github.com/user',
        'https://api.github.com/user/emails?per_page=100',
      ]);
    },
  );
  it.each([true, false])(
    'binds callback, browser and nonce and validates verified email (%s)',
    async (verified) => {
      const { redis, url, input } = await setup();
      const issued = +now / 1000;
      const token = jwt({
        iss: 'https://accounts.google.com',
        aud: client.id,
        nonce: url.searchParams.get('nonce'),
        iat: issued,
        exp: issued + 300,
        sub: 'subject',
        email: 'Owner@example.test',
        email_verified: verified,
      });
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(Response.json({ id_token: token }))
        .mockResolvedValueOnce(Response.json({ keys: [jwk] }));
      vi.stubGlobal('fetch', fetchMock);
      await expect(
        finishMailboxOAuth(redis, { ...input, browser: 'b'.repeat(43) }, client, callback, now),
      ).resolves.toBeUndefined();
      await expect(
        finishMailboxOAuth(redis, input, client, callback + '2', now),
      ).resolves.toBeUndefined();
      expect(fetchMock).not.toHaveBeenCalled();
      await expect(finishMailboxOAuth(redis, input, client, callback, now)).resolves.toEqual(
        verified
          ? { email: 'owner@example.test', subject: 'subject', method: 'google.com' }
          : undefined,
      );
      await expect(
        finishMailboxOAuth(redis, input, client, callback, now),
      ).resolves.toBeUndefined();
      expect(fetchMock).toHaveBeenCalledTimes(2);
    },
  );
});
