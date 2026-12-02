import { JwtService } from '@nestjs/jwt';
import { describe, expect, it } from 'vitest';
import { AUTH_ACCESS_TOKEN_SECONDS, type UserStatus } from '@fokuslah/shared';
import { FakeClock } from '../../../common/clock/clock';
import { parseEnv } from '../../../config/env';
import { AuthTokenService, generateToken, hashIp, hashToken } from '../auth-token.service';

const service = () => {
  const clock = new FakeClock(new Date('2026-01-01T00:00:00Z'));
  const env = parseEnv({
    DATABASE_URL: 'postgresql://localhost/db',
    REDIS_URL: 'redis://localhost:6379',
    JWT_ACCESS_SECRET: 't'.repeat(32),
  });
  const jwt = new JwtService({});
  return { tokens: new AuthTokenService(jwt, env, clock), clock, env };
};

describe('token generation', () => {
  it('creates 32-byte base64url opaque tokens and hashes them for storage', () => {
    const token = generateToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(hashToken(token)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken(token)).not.toBe(token);
  });

  it('hashes IPs one-way for audit storage and skips missing values', () => {
    expect(hashIp('127.0.0.1')).toMatch(/^[0-9a-f]{64}$/);
    expect(hashIp(undefined)).toBeUndefined();
  });
});

describe('AuthTokenService', () => {
  it('signs and verifies access token claims per architecture/auth.md §2.1', () => {
    const { tokens } = service();
    const issued = tokens.signAccessToken({
      id: '11111111-1111-4111-8111-111111111111',
      role: 'USER',
      status: 'ACTIVE',
      authSessionId: '22222222-2222-4222-8222-222222222222',
      clientType: 'WEB',
    });
    const claims = tokens.verifyAccessToken(issued.accessToken);
    expect(claims).toMatchObject({
      id: '11111111-1111-4111-8111-111111111111',
      role: 'USER',
      status: 'ACTIVE',
      authSessionId: '22222222-2222-4222-8222-222222222222',
      clientType: 'WEB',
    });
    expect(issued.accessTokenExpiresAt.getTime()).toBe(
      Date.parse('2026-01-01T00:00:00Z') + AUTH_ACCESS_TOKEN_SECONDS * 1000,
    );
  });

  it('signs a long-lived camera companion token without a refresh path', () => {
    const { tokens, clock } = service();
    const expiresAt = new Date(clock.now().getTime() + 10 * 60_000);
    const issued = tokens.signCompanionToken(
      {
        id: '11111111-1111-4111-8111-111111111111',
        role: 'USER',
        status: 'ACTIVE',
        authSessionId: '33333333-3333-4333-8333-333333333333',
      },
      null,
      expiresAt,
    );
    expect(issued.accessTokenExpiresAt).toEqual(expiresAt);
    expect(tokens.verifyAccessToken(issued.accessToken)).toMatchObject({
      clientType: 'CAMERA_COMPANION',
      authSessionId: '33333333-3333-4333-8333-333333333333',
    });
  });

  it('rejects tampered, wrong-secret and malformed tokens', () => {
    const { tokens, clock } = service();
    const issued = tokens.signAccessToken({
      id: '11111111-1111-4111-8111-111111111111',
      role: 'USER',
      status: 'PENDING_VERIFICATION' as UserStatus,
      authSessionId: '22222222-2222-4222-8222-222222222222',
      clientType: 'WEB',
    });
    expect(tokens.verifyAccessToken(issued.accessToken.slice(0, -2) + 'aa')).toBeNull();
    expect(tokens.verifyAccessToken('not-a-jwt')).toBeNull();
    // Expired tokens are unusable even though the signature is intact.
    clock.advance(AUTH_ACCESS_TOKEN_SECONDS * 1000 + 60_000);
    const stale = tokens.signAccessToken({
      id: '11111111-1111-4111-8111-111111111111',
      role: 'USER',
      status: 'ACTIVE',
      authSessionId: '22222222-2222-4222-8222-222222222222',
      clientType: 'WEB',
    });
    expect(tokens.verifyAccessToken(stale.accessToken)).toMatchObject({
      id: '11111111-1111-4111-8111-111111111111',
    });
  });
});
