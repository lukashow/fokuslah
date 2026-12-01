import { randomUUID } from 'node:crypto';
import { distractionTargets, presets, users, type Database } from '@fokuslah/db';
import { DISTRACTION_TARGET_MAX, type AuthClientType } from '@fokuslah/shared';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { DB } from '../src/infrastructure/database/database.module';
import { AuthTokenService } from '../src/modules/auth/auth-token.service';
import { useApiFixture } from './fixtures/app';

describe('M4-02 owner-scoped distraction targets and active presets', () => {
  const f = useApiFixture();
  const targetsPath = '/api/v1/distraction-targets';
  const presetsPath = '/api/v1/presets';
  const db = () => f().app.get<Database>(DB);
  const token = (id: string, clientType: AuthClientType = 'WEB') => ({
    authorization:
      'Bearer ' +
      f().app.get(AuthTokenService).signAccessToken({
        id,
        clientType,
        status: 'ACTIVE',
        role: 'USER',
        authSessionId: randomUUID(),
      }).accessToken,
  });
  const owner = async () => {
    const id = randomUUID();
    await db()
      .insert(users)
      .values({
        id,
        email: id + '@example.test',
        passwordHash: 'fixture-not-for-login',
        displayName: 'M4 fixture',
        status: 'ACTIVE',
        termsVersion: 'e2e',
        termsAcceptedAt: f().clock.now(),
        emailVerifiedAt: f().clock.now(),
      });
    return { id, headers: token(id) };
  };
  const putPreset = async (
    values: Pick<typeof presets.$inferInsert, 'kind' | 'items'> &
      Partial<typeof presets.$inferInsert>,
  ) => {
    const id = randomUUID();
    await db()
      .insert(presets)
      .values({ id, key: 'm402-' + id, nameKey: 'test.preset', ...values });
    return id;
  };

  it('requires an active account and denies restricted camera companion tokens on user catalog and target routes', async () => {
    const user = await owner();
    for (const path of [targetsPath, presetsPath]) {
      await f().http.get(path).expect(401);
      await f().http.get(path).set(token(user.id, 'CAMERA_COMPANION')).expect(403);
    }
  });

  const input = {
    type: 'DOMAIN',
    value: 'https://www.YouTube.com/watch?v=1',
    category: 'VIDEO_STREAMING',
  };

  it('AC-SCR-07: normalizes a URL and rejects an equivalent duplicate for the same owner', async () => {
    const a = await owner();
    const { body: row } = await f().http.post(targetsPath).set(a.headers).send(input).expect(201);
    expect(row).toMatchObject({
      value: 'youtube.com',
      presetId: null,
      blockInFocusMode: true,
      blockUntilDailyGoal: false,
      createdAt: f().clock.now().toISOString(),
    });
    expect(row).not.toHaveProperty('userId');
    const duplicate = await f()
      .http.post(targetsPath)
      .set(a.headers)
      .send({ ...input, value: 'm.youtube.com' })
      .expect(409);
    expect(duplicate.body.error.code).toBe('DISTRACTION_TARGET_EXISTS');
  });

  it('isolates each owner’s target list, mutations and duplicate checks', async () => {
    const a = await owner();
    const b = await owner();
    const { body: row } = await f().http.post(targetsPath).set(a.headers).send(input).expect(201);
    const path = targetsPath + '/' + row.id;
    await f().http.patch(path).set(b.headers).send({ category: 'OTHER' }).expect(404);
    await f().http.delete(path).set(b.headers).expect(404);
    await f().http.get(targetsPath).set(b.headers).expect(200, []);
    await f().http.post(targetsPath).set(b.headers).send(input).expect(201);
  });

  it('allows the owner to edit category and blocking flags but not identity fields', async () => {
    const a = await owner();
    const { body: row } = await f().http.post(targetsPath).set(a.headers).send(input).expect(201);
    const path = targetsPath + '/' + row.id;
    const { body: changed } = await f()
      .http.patch(path)
      .set(a.headers)
      .send({ category: 'OTHER', blockInFocusMode: false, blockUntilDailyGoal: true })
      .expect(200);
    expect(changed).toMatchObject({
      value: 'youtube.com',
      category: 'OTHER',
      blockInFocusMode: false,
      blockUntilDailyGoal: true,
    });
    for (const invalid of [{}, { value: 'a.co' }, { userId: randomUUID() }])
      await f().http.patch(path).set(a.headers).send(invalid).expect(400);
    await f().http.delete(path).set(a.headers).expect(204);
    await f().http.get(targetsPath).set(a.headers).expect(200, []);
  });

  it('validates type-specific values, trims app names and respects explicit flags', async () => {
    const a = await owner();
    const body = {
      type: 'APP_NAME',
      value: '  Focus Game  ',
      category: 'GAMING',
      blockInFocusMode: false,
    };
    const valid = await f().http.post(targetsPath).set(a.headers).send(body).expect(201);
    expect(valid.body).toMatchObject({
      type: 'APP_NAME',
      value: 'Focus Game',
      blockInFocusMode: false,
    });
    for (const invalid of [
      { value: ' ' },
      { value: 'x'.repeat(61) },
      { type: 'DOMAIN', value: 'localhost' },
      { userId: a.id },
    ]) {
      await f()
        .http.post(targetsPath)
        .set(a.headers)
        .send({ ...body, ...invalid })
        .expect(400);
    }
  });

  it('copies normalized missing items once; deactivation and deletion leave owner rows independent', async () => {
    const a = await owner();
    const presetId = await putPreset({
      kind: 'DISTRACTION_SITES',
      category: null,
      items: ['www.youtube.com', 'https://news.reddit.com/r/music', 'reddit.com'],
    });
    const copy = () =>
      f()
        .http.post(targetsPath + '/from-preset')
        .set(a.headers)
        .send({ presetId });
    await f()
      .http.post(targetsPath)
      .set(a.headers)
      .send({ type: 'DOMAIN', value: 'youtube.com', category: 'VIDEO_STREAMING' })
      .expect(201);
    const { body } = await copy().expect(201);
    expect(body).toHaveLength(1);
    expect(body[0]).toMatchObject({
      type: 'DOMAIN',
      value: 'reddit.com',
      category: 'OTHER',
      presetId,
    });
    await copy().expect(201, []);
    await db()
      .update(presets)
      .set({ items: ['example.com'], isActive: false })
      .where(eq(presets.id, presetId));
    await copy().expect(404);
    const independent = await f().http.get(targetsPath).set(a.headers).expect(200);
    expect(independent.body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          value: 'youtube.com',
          category: 'VIDEO_STREAMING',
          presetId: null,
        }),
        expect.objectContaining({ value: 'reddit.com', presetId }),
      ]),
    );
    await db().delete(presets).where(eq(presets.id, presetId));
    expect((await f().http.get(targetsPath).set(a.headers).expect(200)).body).toEqual(
      expect.arrayContaining([expect.objectContaining({ value: 'reddit.com', presetId: null })]),
    );
  });

  it('filters active presets, gates Android kinds, and refuses non-distraction presets as target sources', async () => {
    const a = await owner();
    const kind = 'DISTRACTING_APPS';
    const one = await putPreset({
      kind,
      items: ['  Focus Game '],
      category: 'GAMING',
      sortOrder: 10,
    });
    const two = await putPreset({ kind, items: ['Game 2'], sortOrder: 20 });
    const hidden = await putPreset({ kind, items: ['Game 3'], isActive: false });
    const android = await putPreset({ kind: 'ANDROID_ALLOWED_APPS', items: ['test.app'] });
    const allow = await putPreset({ kind: 'ALLOWLIST_SITES', items: ['example.com'] });
    const list = await f().http.get(presetsPath).query({ kind }).set(a.headers).expect(200);
    const ids = list.body.map((row: { id: string }) => row.id) as string[];
    const fixtureIds = new Set<string>([one, two, hidden, allow, android]);
    expect(ids.filter((id) => fixtureIds.has(id))).toEqual([one, two]);
    expect((await f().http.get(presetsPath).set(a.headers).expect(200)).body).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ id: android })]),
    );
    await f()
      .http.get(presetsPath)
      .query({ kind: 'ANDROID_ALLOWED_APPS' })
      .set(a.headers)
      .expect(404);
    await f().http.get(presetsPath).query({ kind: 'UNKNOWN' }).set(a.headers).expect(400);
    const copy = (presetId: string) =>
      f()
        .http.post(targetsPath + '/from-preset')
        .set(a.headers)
        .send({ presetId });
    for (const id of [hidden, allow, android, randomUUID()])
      expect((await copy(id).expect(404)).body.error.code).toBe('PRESET_NOT_FOUND');
    expect((await copy(one).expect(201)).body[0]).toMatchObject({
      type: 'APP_NAME',
      value: 'Focus Game',
      category: 'GAMING',
      presetId: one,
    });
  });

  it('atomically rejects oversized copies and serializes concurrent adds/copies at the owner cap', async () => {
    const a = await owner();
    await db()
      .insert(distractionTargets)
      .values(
        Array.from({ length: DISTRACTION_TARGET_MAX - 1 }, (_, i) => ({
          userId: a.id,
          type: 'APP_NAME' as const,
          value: 'fixture-' + i,
          category: 'OTHER' as const,
        })),
      );
    const post = (items: string[]) => putPreset({ kind: 'DISTRACTING_APPS', items });
    const copy = (presetId: string) =>
      f()
        .http.post(targetsPath + '/from-preset')
        .set(a.headers)
        .send({ presetId });
    const rejected = await copy(await post(['first', 'second'])).expect(409);
    expect(rejected.body.error.code).toBe('DISTRACTION_TARGET_LIMIT');
    expect((await f().http.get(targetsPath).set(a.headers).expect(200)).body).toHaveLength(
      DISTRACTION_TARGET_MAX - 1,
    );
    const lastPreset = await post(['only-one']);
    const race = await Promise.all([
      copy(lastPreset),
      f()
        .http.post(targetsPath)
        .set(a.headers)
        .send({ type: 'APP_NAME', value: 'manual', category: 'OTHER' }),
    ]);
    expect(race.map((row) => row.status).sort()).toEqual([201, 409]);
    expect(race.find((row) => row.status === 409)?.body.error.code).toBe(
      'DISTRACTION_TARGET_LIMIT',
    );
    expect((await f().http.get(targetsPath).set(a.headers).expect(200)).body).toHaveLength(
      DISTRACTION_TARGET_MAX,
    );
  });
});
