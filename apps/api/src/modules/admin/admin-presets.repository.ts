import { Inject, Injectable } from '@nestjs/common';
import { presets, type Database } from '@fokuslah/db';
import { ANDROID_PRESET_KINDS, type PresetKind } from '@fokuslah/shared';
import { asc, eq, notInArray } from 'drizzle-orm';
import { AppException } from '../../common/errors/app.exception';
import { DB } from '../../infrastructure/database/database.module';
import { auditCatalog, presetFields, type PresetRow, type Transaction } from './catalog-audit';

@Injectable()
export class AdminPresetsRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  list(kind: PresetKind | undefined, android: boolean) {
    const visible = kind
      ? eq(presets.kind, kind)
      : android
        ? undefined
        : notInArray(presets.kind, [...ANDROID_PRESET_KINDS]);
    return this.db
      .select()
      .from(presets)
      .where(visible)
      .orderBy(asc(presets.sortOrder), asc(presets.key));
  }

  create(actor: string, values: typeof presets.$inferInsert) {
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(presets)
        .values(values)
        .onConflictDoNothing({ target: presets.key })
        .returning();
      if (!row) throw new AppException('CONFLICT');
      await auditCatalog(tx, actor, 'ADMIN_PRESET_CREATE', row.id, null, presetFields(row));
      return row;
    });
  }

  update(
    actor: string,
    id: string,
    now: Date,
    prepare: (before: PresetRow) => typeof presets.$inferInsert,
  ) {
    return this.db.transaction(async (tx) => {
      const before = await this.lock(tx, id);
      const [row] = await tx
        .update(presets)
        .set({ ...prepare(before), updatedAt: now })
        .where(eq(presets.id, id))
        .returning();
      if (!row) throw new AppException('PRESET_NOT_FOUND');
      await auditCatalog(
        tx,
        actor,
        'ADMIN_PRESET_UPDATE',
        id,
        presetFields(before),
        presetFields(row),
      );
      return row;
    });
  }

  remove(actor: string, id: string, checkKind: (kind: PresetKind) => void) {
    return this.db.transaction(async (tx) => {
      const before = await this.lock(tx, id);
      checkKind(before.kind);
      if (before.isActive) throw new AppException('PRESET_ACTIVE');
      await tx.delete(presets).where(eq(presets.id, id));
      await auditCatalog(tx, actor, 'ADMIN_PRESET_DELETE', id, presetFields(before), null);
    });
  }

  private async lock(tx: Transaction, id: string) {
    const [row] = await tx.select().from(presets).where(eq(presets.id, id)).for('update');
    if (!row) throw new AppException('PRESET_NOT_FOUND');
    return row;
  }
}
