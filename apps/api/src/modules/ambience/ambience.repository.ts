import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq } from 'drizzle-orm';
import type { MediaKind } from '@fokuslah/shared';
import { mediaAssets, type Database } from '@fokuslah/db';
import { DB } from '../../infrastructure/database/database.module';

@Injectable()
export class AmbienceRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  listActive(kind?: MediaKind) {
    const filters = [eq(mediaAssets.isActive, true)];
    if (kind) filters.push(eq(mediaAssets.kind, kind));
    return this.db
      .select()
      .from(mediaAssets)
      .where(and(...filters))
      .orderBy(asc(mediaAssets.sortOrder), asc(mediaAssets.id));
  }
}
