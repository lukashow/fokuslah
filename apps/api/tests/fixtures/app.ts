import type { Type } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll } from 'vitest';
import { AppModule } from '../../src/app.module';
import { Clock, FakeClock } from '../../src/common/clock/clock';
import { configureHttp } from '../../src/http';
import { MailpitClient } from './mailpit';

/** Load the real module graph and HTTP boundary; only the clock is replaced. */
export async function createApiFixture(controllers: Type[] = []) {
  const clock = new FakeClock(new Date('2026-01-01T00:00:00Z'));
  const module = await Test.createTestingModule({ imports: [AppModule], controllers })
    .overrideProvider(Clock)
    .useValue(clock)
    .compile();
  const app = module.createNestApplication<NestExpressApplication>({ logger: false });
  try {
    configureHttp(app);
    await app.init();
    return {
      app,
      clock,
      http: request(app.getHttpServer()),
      mailpit: new MailpitClient(process.env.MAILPIT_URL_TEST),
    };
  } catch (error) {
    await app.close();
    throw error;
  }
}

export function useApiFixture(controllers: Type[] = []) {
  let fixture: Awaited<ReturnType<typeof createApiFixture>>;
  beforeAll(async () => {
    fixture = await createApiFixture(controllers);
  });
  afterAll(async () => {
    await fixture?.app.close();
  });
  return () => fixture;
}
