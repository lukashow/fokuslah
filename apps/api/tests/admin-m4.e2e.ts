import { randomUUID } from 'node:crypto';
import { compare, hash } from 'bcrypt';
import { beforeAll, describe, expect, it } from 'vitest';
import { asc, eq } from 'drizzle-orm';
import {
  auditLogs,
  mediaAssets,
  presets,
  seedDatabase,
  userPreferences,
  users,
  type Database,
} from '@fokuslah/db';
import { DEFAULT_PREFERENCES, UserPreferencesSchema } from '@fokuslah/schemas';
import { DB } from '../src/infrastructure/database/database.module';
import { AuthTokenService } from '../src/modules/auth/auth-token.service';
import { AdminService } from '../src/modules/admin/admin.service';
import { useApiFixture } from './fixtures/app';

describe('M4-02 admin catalog', () => {
  const fixture = useApiFixture();
  const base = '/api/v1/admin';
  const presetRoute = base + '/presets',
    mediaRoute = base + '/media-assets';
  const seedAccount = {
    email: 'seed-' + randomUUID() + '@example.test',
    password: randomUUID(),
    defaults: UserPreferencesSchema.parse({
      ...DEFAULT_PREFERENCES,
      monitoringConsentAt: null,
      screenConsentAt: null,
      browserEnrichmentConsentAt: null,
    }),
  };
  const hasher = {
    hash: (s: string) => hash(s, 4),
    verify: (s: string, h: string) => compare(s, h),
  };
  let db: Database, adminId: string, admin: string, user: string, companion: string;
  const authorization = (value: string) => ({
    Authorization: 'Bearer ' + value,
    'x-client-type': 'WEB',
  });

  beforeAll(async () => {
    const { app } = fixture();
    db = app.get<Database>(DB);
    await seedDatabase(db, seedAccount, hasher);
    const [seeded] = await db.select().from(users).where(eq(users.email, seedAccount.email));
    adminId = seeded!.id;
    const [member] = await db
      .insert(users)
      .values({
        email: randomUUID() + '@example.test',
        passwordHash: await hasher.hash(randomUUID()),
        role: 'USER',
        status: 'ACTIVE',
        displayName: 'Member',
        termsVersion: seeded!.termsVersion,
        termsAcceptedAt: seeded!.termsAcceptedAt,
      })
      .returning({ id: users.id });
    const [settings] = await db
      .select()
      .from(userPreferences)
      .where(eq(userPreferences.userId, adminId));
    await db.insert(userPreferences).values({ ...settings!, userId: member!.id });
    const tokens = app.get(AuthTokenService);
    const principal = (
      id: string,
      role: 'ADMIN' | 'USER',
      clientType: 'WEB' | 'CAMERA_COMPANION',
    ) =>
      tokens.signAccessToken({
        id,
        role,
        clientType,
        status: 'ACTIVE',
        authSessionId: randomUUID(),
      }).accessToken;
    admin = principal(adminId, 'ADMIN', 'WEB');
    user = principal(member!.id, 'USER', 'WEB');
    companion = principal(adminId, 'ADMIN', 'CAMERA_COMPANION');
  });

  it('AC-ADM-01: every admin method denies normal users and companion credentials, including admin companions', async () => {
    const http = fixture().http,
      id = randomUUID();
    for (const token of [user, companion]) {
      for (const call of [
        http.get(presetRoute),
        http.post(presetRoute),
        http.patch(presetRoute + '/' + id),
        http.delete(presetRoute + '/' + id),
        http.get(mediaRoute),
        http.post(mediaRoute),
        http.patch(mediaRoute + '/' + id),
      ]) {
        const response = await call.set(authorization(token)).expect(403);
        expect(response.body.error.code).toBe('FORBIDDEN');
      }
    }
    await http.get(presetRoute).expect(401);
  });

  it('AC-ADM-02: catalog administration grants no access to another user’s session', async () => {
    const { http } = fixture();
    const response = await http
      .post('/api/v1/focus-sessions')
      .set(authorization(user))
      .send({
        name: 'Owner session',
        category: 'STUDY',
        timerConfig: seedAccount.defaults.focusDefaults,
        monitoringConfig: seedAccount.defaults.monitoringDefaults,
        connectionId: 'catalog-owner',
      })
      .expect(201);
    const path = '/api/v1/focus-sessions/' + String(response.body.id);
    await http.get(path).set(authorization(user)).expect(200);
    const other = await http.get(path).set(authorization(admin)).expect(404);
    expect(other.body.error.code).toBe('SESSION_NOT_FOUND');
    await http
      .post(path + '/end')
      .set(authorization(user))
      .send({})
      .expect(200);
  });

  it('AC-ADM-03/04: normalizes before insert, validates merged edits, cannot delete active, audits each success only', async () => {
    const { http } = fixture();
    const auth = authorization(admin);
    const input = {
      kind: 'DISTRACTION_SITES',
      nameKey: 'presets.example',
      key: randomUUID(),
      items: ['https://YouTube.com/'],
    };
    const created = await http.post(presetRoute).set(auth).send(input).expect(201);
    const id = String(created.body.id),
      path = presetRoute + '/' + id;
    const [stored] = await db.select().from(presets).where(eq(presets.id, id));
    expect(stored!.items).toEqual(['youtube.com']);
    expect(created.body.createdAt).toEqual(expect.any(String));
    await http.post(presetRoute).set(auth).send(input).expect(409);
    expect((await http.delete(path).set(auth).expect(409)).body.error.code).toBe('PRESET_ACTIVE');
    await http
      .patch(path)
      .set(auth)
      .send({ items: ['bad domain'] })
      .expect(400);
    await http.patch(path).set(auth).send({ isActive: false }).expect(200);
    const listed = await http
      .get(presetRoute + '?kind=DISTRACTION_SITES')
      .set(auth)
      .expect(200);
    expect(listed.body).toContainEqual(expect.objectContaining({ id, isActive: false }));
    await http.delete(path).set(auth).expect(204);
    await http.delete(path).set(auth).expect(404);
    const rows = await db.select().from(auditLogs).where(eq(auditLogs.entityId, id));
    expect(rows.map((r) => r.action).sort()).toEqual([
      'ADMIN_PRESET_CREATE',
      'ADMIN_PRESET_DELETE',
      'ADMIN_PRESET_UPDATE',
    ]);
    expect(rows.every((r) => r.userId === adminId && r.actorRole === 'ADMIN')).toBe(true);
    expect(rows.find((r) => r.action === 'ADMIN_PRESET_UPDATE')?.details).toEqual({
      before: { isActive: true },
      after: { isActive: false },
    });
    expect(JSON.stringify(rows)).not.toContain('youtube.com');
  });

  it('FR-ADM-04/AC-ADM-04: verifies packaged media, stores only video id, restricts metadata writes, audits once', async () => {
    const { http } = fixture(),
      auth = authorization(admin);
    const input = {
      kind: 'BACKGROUND_IMAGE',
      source: 'STATIC',
      title: 'Local asset',
      license: 'CC0',
      url: '/media/backgrounds/quiet-horizon.svg',
    };
    const auditForActor = () =>
      db.select({ id: auditLogs.id }).from(auditLogs).where(eq(auditLogs.userId, adminId));
    const before = await auditForActor();
    for (const url of [
      '/media/missing.png',
      '/media/../manifest.json',
      'https://example.test/image.jpg',
    ])
      await http
        .post(mediaRoute)
        .set(auth)
        .send({ ...input, url })
        .expect(400);
    const asset = await http.post(mediaRoute).set(auth).send(input).expect(201);
    const path = mediaRoute + '/' + String(asset.body.id);
    await http.patch(path).set(auth).send({ url: '/media/other.svg' }).expect(400);
    await http.patch(path).set(auth).send({ title: 'Edited', isActive: false }).expect(200);
    const listed = await http.get(mediaRoute).set(auth).expect(200);
    expect(listed.body).toContainEqual(
      expect.objectContaining({ id: asset.body.id, isActive: false, title: 'Edited' }),
    );
    const video = { ...input, source: 'YOUTUBE', kind: 'BACKGROUND_VIDEO' };
    await http
      .post(mediaRoute)
      .set(auth)
      .send({ ...video, url: 'https://example.test/watch?v=abcdefghijk' })
      .expect(400);
    const clip = await http
      .post(mediaRoute)
      .set(auth)
      .send({ ...video, url: 'https://youtu.be/abcdefghijk' })
      .expect(201);
    expect(clip.body.url).toBe('abcdefghijk');
    expect(await auditForActor()).toHaveLength(before.length + 3);
    const logs = await db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.entityId, String(asset.body.id)));
    expect(logs.map((r) => r.action).sort()).toEqual(['ADMIN_MEDIA_CREATE', 'ADMIN_MEDIA_UPDATE']);
    expect(JSON.stringify(logs)).not.toContain('quiet-horizon');
  });

  it('AC-ADM-04: an audit insert failure rolls the catalog write back', async () => {
    // The absent actor fails the audit FK after the preset INSERT has succeeded.
    const key = randomUUID();
    await expect(
      fixture()
        .app.get(AdminService)
        .createPreset(randomUUID(), {
          key,
          nameKey: 'presets.example',
          kind: 'DISTRACTING_APPS',
          items: ['Example'],
        }),
    ).rejects.toThrow();
    expect(await db.select().from(presets).where(eq(presets.key, key))).toEqual([]);
  });

  it('FR-ADM-07/AC-ADM-05: seed is repeatable; Android reference catalogs stay hidden while disabled', async () => {
    const identity = async () => ({
      presets: await db
        .select({ id: presets.id, key: presets.key })
        .from(presets)
        .orderBy(asc(presets.id)),
      media: await db.select({ id: mediaAssets.id }).from(mediaAssets).orderBy(asc(mediaAssets.id)),
      admin: await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, seedAccount.email)),
    });
    const before = await identity();
    await seedDatabase(db, seedAccount, hasher);
    expect(await identity()).toEqual(before);
    const row = before.presets.find((p) => p.key === 'android-system-critical');
    expect(row).toBeDefined();
    const http = fixture().http,
      auth = authorization(admin);
    const visible = await http.get(presetRoute).set(auth).expect(200);
    expect(visible.body).not.toContainEqual(expect.objectContaining({ id: row!.id }));
    await http
      .get(presetRoute + '?kind=ANDROID_SYSTEM_CRITICAL')
      .set(auth)
      .expect(404);
    await http
      .patch(presetRoute + '/' + row!.id)
      .set(auth)
      .send({ isActive: false })
      .expect(404);
    await http
      .delete(presetRoute + '/' + row!.id)
      .set(auth)
      .expect(404);
  });
});
