import { createServer } from 'node:http';
import { pinoHttp } from 'pino-http';
import supertest from 'supertest';
import { expect, it } from 'vitest';
import { parseEnv } from '../config/env';
import { logOptions } from './logging';
import { requestId } from './request-context';

it('accepts a bounded correlation id or creates a fresh ULID', () => {
  expect(requestId('client-123')).toBe('client-123');
  const first = requestId('unsafe id\r\n');
  expect(first).toMatch(/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/);
  expect(requestId(undefined)).not.toBe(first);
});

it('logs only permitted metadata even on an error; suppresses probe traffic at info', async () => {
  const records: string[] = [];
  const env = parseEnv({
    DATABASE_URL: 'postgresql://localhost/test',
    REDIS_URL: 'redis://localhost',
    JWT_ACCESS_SECRET: 'p'.repeat(32),
    LOG_LEVEL: 'info',
  });
  const middleware = pinoHttp(logOptions(env), { write: (line: string) => records.push(line) });
  const server = createServer((req, res) => {
    const health = req.url === '/api/v1/health';
    Object.assign(req, {
      id: 'correlation-1',
      route: { path: health ? '/api/v1/health' : '/fixture/:id' },
      body: { image: 'CANARY-body' },
    });
    middleware(req, res);
    res.setHeader('set-cookie', 'session=CANARY-response');
    if (!health) {
      res.statusCode = 500;
      res.err = new Error('CANARY-provider');
      req.log.info(
        { input: { password: 'CANARY-password', keys: 'CANARY-keys', prompt: 'CANARY-prompt' } },
        'application record',
      );
    }
    res.end();
  });
  await supertest(server).get('/api/v1/health').expect(200);
  expect(records).toHaveLength(0);
  await supertest(server)
    .get('/fixture/CANARY-id?token=CANARY-query')
    .set('authorization', 'Bearer CANARY-auth')
    .set('cookie', 'a=CANARY-cookie')
    .set('x-client-type', 'CANARY-unknown')
    .expect(500);
  expect(records).toHaveLength(2);
  expect(records.join('')).not.toContain('CANARY');
  expect(JSON.parse(records[1])).toMatchObject({
    requestId: 'correlation-1',
    method: 'GET',
    route: '/fixture/:id',
    clientType: 'WEB',
    status: 500,
    durationMs: expect.any(Number),
  });
});
