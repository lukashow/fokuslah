import { randomUUID } from 'node:crypto';
import { open, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import type { Database } from '@fokuslah/db';
import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type Redis from 'ioredis';
import { API_ENV, type ApiEnv } from '../../config/env';
import { DB } from '../../infrastructure/database/database.module';
import { REDIS } from '../../infrastructure/redis/redis.module';

@Injectable()
export class HealthRepository {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(API_ENV) private readonly env: ApiEnv,
  ) {}

  async checkDatabase(): Promise<void> {
    await this.db.execute(sql`SELECT 1`);
  }

  async checkRedis(): Promise<void> {
    if ((await this.redis.ping()) !== 'PONG') throw new Error('Redis probe failed');
  }

  async checkStorage(): Promise<void> {
    // Test the mounted directory, not just its mode bits (which are unreliable on
    // Windows, read-only mounts and ACLs). Never touch a user object or create a mount.
    const path = join(this.env.FILE_STORAGE_DIR, `.health-${randomUUID()}`);
    const probe = await open(path, 'wx', 0o600);
    try {
      await probe.close();
    } finally {
      await unlink(path);
    }
  }
}
