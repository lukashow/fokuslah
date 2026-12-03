import { Body, Controller, Get, Post } from '@nestjs/common';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import { ZodSerializerDto } from 'nestjs-zod';
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { Public } from '../src/common/auth/public.decorator';
import { HealthDto } from '../src/modules/health/dto/health.dto';
import { useApiFixture } from './fixtures/app';

// Registered in this test module only. No M1 routes or mock auth in the production graph.
@Controller('boundary-fixture')
class BoundaryFixtureController {
  @Get('private')
  @SkipThrottle()
  privateRoute() {
    return 'unreachable';
  }

  @Get('limited')
  @Public()
  @Throttle({ default: { limit: 1, ttl: 60_000 } })
  limited() {
    return { ok: true };
  }

  @Get('write-budget')
  @Throttle({ default: { limit: 1, ttl: 60_000 } })
  writeBudget() {
    return { ok: true };
  }

  @Post('write-budget')
  @Throttle({ default: { limit: 1, ttl: 60_000 } })
  writeBudgetPost() {
    return { ok: true };
  }

  @Post('write-budget-anon')
  @Public()
  @Throttle({ default: { limit: 1, ttl: 60_000 } })
  writeBudgetAnon() {
    return { ok: true };
  }

  @Get('ordinary')
  @Public()
  ordinary() {
    return { ok: true };
  }

  @Post('roundtrip')
  @SkipThrottle()
  @Public()
  @ZodSerializerDto(HealthDto)
  roundTrip(@Body() value: HealthDto) {
    return { ...value, internal: 'must not serialize' };
  }
}

describe('global HTTP boundary', () => {
  const fixture = useApiFixture([BoundaryFixtureController]);
  const prefix = '/api/v1/boundary-fixture';

  /** Register + verify via Mailpit so the account passes AccountStatusGuard. */
  const verifiedToken = async (ip: string): Promise<string> => {
    const email = `cr-0021-${randomUUID()}@example.test`;
    const { http, mailpit } = fixture();
    await http
      .post('/api/v1/auth/register')
      .set('X-Forwarded-For', ip)
      .send({
        email,
        displayName: 'CR-0021',
        password: 'focus1234',
        acceptTerms: true,
        termsVersion: '2026-11-01',
      })
      .expect(201);
    const [id] = await mailpit.messageIds(email);
    if (!id) throw new Error('Verification email not found');
    const raw = await mailpit.readRaw(id);
    // Mailpit serves quoted-printable: strip soft line breaks before matching.
    const decoded = raw.replace(/=\r?\n/g, '').replace(/=3D/gi, '=');
    const match = decoded.match(/verify-email\?token=([A-Za-z0-9_-]+)/);
    if (!match?.[1]) throw new Error('No verification token');
    const verified = await http
      .post('/api/v1/auth/verify-email')
      .send({ token: match[1] })
      .expect(200);
    return verified.body.accessToken as string;
  };

  it('denies unmarked routes even when a bearer header is present', async () => {
    const res = await fixture()
      .http.get(prefix + '/private')
      .set('Authorization', 'Bearer not-authenticated')
      .expect(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('applies the Redis request limit and returns the catalog error', async () => {
    await fixture()
      .http.get(prefix + '/limited')
      .expect(200);
    const res = await fixture()
      .http.get(prefix + '/limited')
      .expect(429);
    expect(res.body.error.code).toBe('RATE_LIMITED');
    await fixture()
      .http.get(prefix + '/ordinary')
      .expect(200);
  });

  it('keys per-IP limits by the forwarded client IP behind a trusted proxy', async () => {
    // The test socket is loopback, so the proxy hop is trusted and X-Forwarded-For
    // supplies the real client. Without it every anonymous caller shares one bucket.
    await fixture()
      .http.get(prefix + '/limited')
      .set('X-Forwarded-For', '203.0.113.10')
      .expect(200);
    await fixture()
      .http.get(prefix + '/limited')
      .set('X-Forwarded-For', '203.0.113.10')
      .expect(429);
    await fixture()
      .http.get(prefix + '/limited')
      .set('X-Forwarded-For', '203.0.113.11')
      .expect(200);
  });

  it('CR-0021: authenticated read-only requests are never throttled', async () => {
    // A verified account passes AccountStatusGuard, so req.user is set; GETs
    // skip the global and default throttlers entirely, so a route whose
    // anonymous budget is one request can be called repeatedly.
    const token = await verifiedToken('203.0.113.20');
    const auth = { Authorization: `Bearer ${token}` };
    for (let i = 0; i < 5; i++) {
      await fixture()
        .http.get(prefix + '/write-budget')
        .set(auth)
        .set('X-Forwarded-For', '203.0.113.20')
        .expect(200);
    }
  });

  it('CR-0021: authenticated write requests get the doubled module budget', async () => {
    // The /write-budget route declares a stricter per-route limit (limit: 1)
    // that applies to every caller, so the module-level doubling is observed
    // through the X-RateLimit headers instead: the global/default throttlers
    // resolve the doubled limit (240/min) for an authenticated POST and the
    // anonymous one (60/min) otherwise. The route-level 429 is proven by the
    // anonymous test below.
    const token = await verifiedToken('203.0.113.21');
    const auth = { Authorization: `Bearer ${token}` };
    const authenticated = await fixture()
      .http.post(prefix + '/write-budget')
      .set(auth)
      .set('X-Forwarded-For', '203.0.113.21')
      .send({});
    // The route-level throttle (limit: 1) fires on the second call; the first
    // reports the module-level global budget resolved for this caller.
    expect(authenticated.headers['x-ratelimit-limit-global']).toBe('240');
  });

  it('CR-0021: anonymous write requests keep the single budget', async () => {
    const first = await fixture()
      .http.post(prefix + '/write-budget-anon')
      .set('X-Forwarded-For', '203.0.113.22')
      .send({})
      .expect(201);
    expect(first.headers['x-ratelimit-limit-global']).toBe('60');
    await fixture()
      .http.post(prefix + '/write-budget-anon')
      .set('X-Forwarded-For', '203.0.113.22')
      .send({})
      .expect(429);
  });

  it('validates input and strips undeclared output fields', async () => {
    const invalid = await fixture()
      .http.post(prefix + '/roundtrip')
      .send({ status: 'private-input' })
      .expect(400);
    expect(invalid.body.error.code).toBe('VALIDATION_FAILED');
    expect(invalid.text).not.toContain('private-input');
    await fixture()
      .http.post(prefix + '/roundtrip')
      .send({ status: 'ok' })
      .expect(201, { status: 'ok' });
  });

  it('sets Helmet headers and does not allow a third-party origin to read the response', async () => {
    const res = await fixture()
      .http.get('/api/v1/health')
      .set('Origin', 'https://foreign.invalid')
      .expect(200);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
});
