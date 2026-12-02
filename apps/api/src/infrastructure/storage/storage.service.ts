import { Inject, Injectable, Logger } from '@nestjs/common';
import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { and, eq, isNotNull, isNull, sql } from 'drizzle-orm';
import { STORAGE_USER_QUOTA_BYTES, STORED_OBJECT_PURPOSES } from '@fokuslah/shared';
import { storedObjects, type Database } from '@fokuslah/db';
import { AppException } from '../../common/errors/app.exception';
import { API_ENV, type ApiEnv } from '../../config/env';
import { DB } from '../database/database.module';

const MAGIC = Buffer.from('FKE1');
const IV_BYTES = 12;
const TAG_BYTES = 16;

export type StoredObjectRow = typeof storedObjects.$inferSelect;
type StoredObjectPurpose = (typeof STORED_OBJECT_PURPOSES)[number];

/** ADR 0014: AES-256-GCM files under `objects/<shard>/<id>.enc`. */
@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly keys = new Map<number, Buffer>();
  private readonly root: string;

  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(API_ENV)
    private readonly env: Pick<
      ApiEnv,
      'FILE_STORAGE_DIR' | 'FILE_ENCRYPTION_KEYS' | 'FILE_ENCRYPTION_ACTIVE_KEY_VERSION'
    >,
  ) {
    this.root = resolve(env.FILE_STORAGE_DIR);
    const activeVersion = env.FILE_ENCRYPTION_ACTIVE_KEY_VERSION;
    for (const entry of (env.FILE_ENCRYPTION_KEYS ?? '').split(',')) {
      if (!entry) continue;
      const [version, encoded] = entry.includes(':')
        ? entry.split(':')
        : [String(activeVersion), entry];
      if (!version || !encoded) continue;
      this.keys.set(Number(version), Buffer.from(encoded, 'base64'));
    }
  }

  private activeKey(): { version: number; key: Buffer } {
    const version = this.env.FILE_ENCRYPTION_ACTIVE_KEY_VERSION;
    const key = this.keys.get(version);
    if (!key || key.length !== 32)
      throw new AppException('INTERNAL_ERROR', { reason: 'storage key unavailable' });
    return { version, key };
  }

  private path(id: string): string {
    return resolve(this.root, 'objects', id.slice(0, 2), `${id}.enc`);
  }

  async put(
    userId: string,
    purpose: StoredObjectPurpose,
    mimeType: string,
    data: Buffer,
  ): Promise<StoredObjectRow> {
    const [used] = await this.db
      .select({ total: sql<number>`coalesce(sum(${storedObjects.sizeBytes}), 0)::bigint` })
      .from(storedObjects)
      .where(and(eq(storedObjects.userId, userId), isNull(storedObjects.deletedAt)));
    if (Number(used?.total ?? 0) + data.length > STORAGE_USER_QUOTA_BYTES)
      throw new AppException('PAYLOAD_TOO_LARGE');
    const id = randomUUID();
    const { version, key } = this.activeKey();
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(Buffer.from(id));
    const ciphertext = Buffer.concat([cipher.update(data), cipher.final()]);
    const header = Buffer.from([...MAGIC, version]);
    const payload = Buffer.concat([header, iv, ciphertext, cipher.getAuthTag()]);
    const path = this.path(id);
    await mkdir(dirname(path), { recursive: true, mode: 0o700 });
    const temporary = `${path}.tmp`;
    await writeFile(temporary, payload, { mode: 0o600 });
    await rename(temporary, path);
    try {
      const [row] = await this.db
        .insert(storedObjects)
        .values({
          id,
          userId,
          purpose,
          sizeBytes: data.length,
          mimeType,
          sha256: createHash('sha256').update(data).digest('hex'),
          keyVersion: version,
        })
        .returning();
      if (!row) throw new Error('Stored object insert returned no row');
      return row;
    } catch (error) {
      await unlink(path).catch(() => {});
      throw error;
    }
  }

  async get(objectId: string, userId: string): Promise<{ meta: StoredObjectRow; data: Buffer }> {
    const [meta] = await this.db
      .select()
      .from(storedObjects)
      .where(
        and(
          eq(storedObjects.id, objectId),
          eq(storedObjects.userId, userId),
          isNull(storedObjects.deletedAt),
        ),
      )
      .limit(1);
    if (!meta) throw new AppException('NOT_FOUND');
    const payload = await readFile(this.path(meta.id)).catch(() => {
      this.logger.error('Stored object file is missing');
      throw new AppException('NOT_FOUND');
    });
    if (payload.subarray(0, 4).toString() !== MAGIC.toString())
      throw new AppException('INTERNAL_ERROR', { reason: 'invalid storage header' });
    const version = payload[4] ?? -1;
    const key = this.keys.get(version);
    if (!key || key.length !== 32)
      throw new AppException('INTERNAL_ERROR', { reason: 'storage key version unavailable' });
    const iv = payload.subarray(5, 5 + IV_BYTES);
    const tag = payload.subarray(payload.length - TAG_BYTES);
    const ciphertext = payload.subarray(5 + IV_BYTES, payload.length - TAG_BYTES);
    try {
      const decipher = createDecipheriv('aes-256-gcm', key, iv);
      decipher.setAAD(Buffer.from(meta.id));
      decipher.setAuthTag(tag);
      return {
        meta,
        data: Buffer.concat([decipher.update(ciphertext), decipher.final()]),
      };
    } catch {
      throw new AppException('INTERNAL_ERROR', { reason: 'storage integrity check failed' });
    }
  }

  async delete(objectId: string, userId: string): Promise<void> {
    const rows = await this.db
      .update(storedObjects)
      .set({ deletedAt: new Date() })
      .where(and(eq(storedObjects.id, objectId), eq(storedObjects.userId, userId)))
      .returning({ id: storedObjects.id });
    if (rows.length === 0) return;
    await unlink(this.path(objectId)).catch(() => {});
  }

  /** Hard-deletes files for rows already removed from the database (account purge). */
  async deleteFiles(ids: string[]): Promise<void> {
    for (const id of ids) await unlink(this.path(id)).catch(() => {});
  }

  /** Maintenance: remove soft-deleted files and rows. */
  async purgeDeleted(): Promise<number> {
    const rows = await this.db
      .select({ id: storedObjects.id })
      .from(storedObjects)
      .where(isNotNull(storedObjects.deletedAt));
    for (const row of rows) await unlink(this.path(row.id)).catch(() => {});
    if (rows.length > 0)
      await this.db.delete(storedObjects).where(isNotNull(storedObjects.deletedAt));
    return rows.length;
  }
}
