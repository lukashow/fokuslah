import { Body, Controller, Get, Post } from '@nestjs/common';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import { ZodSerializerDto } from 'nestjs-zod';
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
