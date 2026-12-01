import { Inject, Injectable } from '@nestjs/common';
import { mediaAssets, type Database } from '@fokuslah/db';
import type { UpdateMediaAssetInput } from '@fokuslah/schemas';
import { asc, eq } from 'drizzle-orm';
import { DB } from '../../infrastructure/database/database.module';
import { AppException } from '../../common/errors/app.exception';
import { auditCatalog, mediaFields } from './catalog-audit';

@Injectable()
export class AdminMediaRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  list() {
    return this.db
      .select()
      .from(mediaAssets)
      .orderBy(asc(mediaAssets.sortOrder), asc(mediaAssets.id));
  }

  create(actor: string, values: typeof mediaAssets.$inferInsert) {
    return this.db.transaction(async (tx) => {
      const [row] = await tx.insert(mediaAssets).values(values).returning();
      if (!row) throw new Error('Media insert returned no row');
      await auditCatalog(tx, actor, 'ADMIN_MEDIA_CREATE', row.id, null, mediaFields(row));
      return row;
    });
  }

  update(actor: string, id: string, values: UpdateMediaAssetInput, now: Date) {
    return this.db.transaction(async (tx) => {
      const [before] = await tx
        .select()
        .from(mediaAssets)
        .where(eq(mediaAssets.id, id))
        .for('update');
      if (!before) throw new AppException('NOT_FOUND');
      const [row] = await tx
        .update(mediaAssets)
        .set({ ...values, updatedAt: now })
        .where(eq(mediaAssets.id, id))
        .returning();
      if (!row) throw new AppException('NOT_FOUND');
      await auditCatalog(
        tx,
        actor,
        'ADMIN_MEDIA_UPDATE',
        id,
        mediaFields(before),
        mediaFields(row),
      );
      return row;
    });
  }
}
