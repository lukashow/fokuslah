import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import { Test as NestTest } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { createDb, mediaAssets } from '@fokuslah/db';
import { inArray } from 'drizzle-orm';
import { AppModule } from '../src/app.module';
import { configureHttp } from '../src/http';
import { MailpitClient } from './fixtures/mailpit';

/** M6-03 ambience: public media catalog and YouTube background validation. */
describe('M6-03 ambience', () => {
  let app: NestExpressApplication;
  let http: ReturnType<typeof request>;
  let mailpit: MailpitClient;
  let clientIp = '172.16.99.1';
  const web = { 'x-client-type': 'WEB' };
  const musicId = randomUUID();
  const inactiveId = randomUUID();

  const uniqueEmail = () => `m6-03-${randomUUID()}@example.test`;
  let ipCounter = 0;
  const register = (email = uniqueEmail()) => {
    clientIp = `172.16.99.${(ipCounter = (ipCounter % 200) + 1)}`;
    return http.post('/api/v1/auth/register').set(web).send({
      email,
      displayName: 'M6-03 User',
      password: 'focus1234',
      acceptTerms: true,
      termsVersion: '2026-11-01',
      timezone: 'Asia/Kuala_Lumpur',
    });
  };

  const tokenFromMail = async (email: string): Promise<string> => {
    await expect
      .poll(async () => (await mailpit.messageIds(email)).length, { timeout: 5000 })
      .toBeGreaterThan(0);
    const ids = await mailpit.messageIds(email);
    const raw = await mailpit.readRaw(ids[0]!);
    const decoded = raw.replaceAll(/=\r?\n/g, '').replaceAll('=3D', '=');
    const match = decoded.match(/verify-email\?token=([A-Za-z0-9_-]+)/);
    if (!match?.[1]) throw new Error('No verification token');
    return match[1];
  };

  const activeUser = async (): Promise<string> => {
    const email = uniqueEmail();
    await register(email).expect(201);
    const verified = await http
      .post('/api/v1/auth/verify-email')
      .set(web)
      .send({ token: await tokenFromMail(email) })
      .expect(200);
    return verified.body.accessToken as string;
  };

  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

  beforeAll(async () => {
    const module = await NestTest.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication<NestExpressApplication>({ logger: false });
    configureHttp(app);
    app.use((req: Request, _res: Response, next: NextFunction) => {
      Object.defineProperty(req, 'ip', { get: () => clientIp });
      next();
    });
    await app.init();
    http = request(app.getHttpServer());
    mailpit = new MailpitClient(process.env.MAILPIT_URL_TEST);

    const connection = createDb(process.env.DATABASE_URL as string);
    try {
      await connection.db.insert(mediaAssets).values([
        {
          id: musicId,
          kind: 'MUSIC',
          source: 'STATIC',
          title: 'Test guitar',
          url: '/media/music/guitar-inspiration.mp3',
          license: 'Pixabay Content License',
          attribution: 'danyvin',
          isActive: true,
          sortOrder: 1,
        },
        {
          id: inactiveId,
          kind: 'MUSIC',
          source: 'STATIC',
          title: 'Hidden track',
          url: '/media/music/guitar-inspiration.mp3',
          license: 'CC0-1.0',
          attribution: null,
          isActive: false,
          sortOrder: 2,
        },
      ]);
    } finally {
      await connection.close();
    }
  });

  afterAll(async () => {
    await app?.close();
    if (!process.env.DATABASE_URL) return;
    const connection = createDb(process.env.DATABASE_URL);
    try {
      await connection.db.delete(mediaAssets).where(inArray(mediaAssets.id, [musicId, inactiveId]));
    } finally {
      await connection.close();
    }
  });

  it('the catalog requires auth and returns active assets by kind', async () => {
    await http.get('/api/v1/media-assets').set(web).expect(401);
    const token = await activeUser();
    const all = await http.get('/api/v1/media-assets').set(web).set(auth(token)).expect(200);
    expect(all.body.map((asset: { id: string }) => asset.id)).toContain(musicId);
    expect(all.body.map((asset: { id: string }) => asset.id)).not.toContain(inactiveId);
    const music = await http
      .get('/api/v1/media-assets?kind=MUSIC')
      .set(web)
      .set(auth(token))
      .expect(200);
    expect(music.body.every((asset: { kind: string }) => asset.kind === 'MUSIC')).toBe(true);
    expect(music.body.every((asset: { isActive: boolean }) => asset.isActive)).toBe(true);
  });

  it('AC-TLS-07: preferences store only the YouTube id and reject lookalikes', async () => {
    const token = await activeUser();
    const stored = await http
      .patch('/api/v1/users/me/preferences')
      .set(web)
      .set(auth(token))
      .send({ ambience: { backgroundYoutubeUrl: 'https://youtu.be/dQw4w9WgXcQ?t=10' } })
      .expect(200);
    expect(stored.body.ambience.backgroundYoutubeUrl).toBe('dQw4w9WgXcQ');
    await http
      .patch('/api/v1/users/me/preferences')
      .set(web)
      .set(auth(token))
      .send({ ambience: { backgroundYoutubeUrl: 'https://evil.com/youtube.com/x' } })
      .expect(400);
  });
});
