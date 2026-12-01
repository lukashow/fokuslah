import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, notInArray } from 'drizzle-orm';
import { distractionTargets, presets, users, type Database } from '@fokuslah/db';
import { ANDROID_PRESET_KINDS } from '@fokuslah/shared';
import { DB } from '../../infrastructure/database/database.module';
import { AppException } from '../../common/errors/app.exception';

export type TargetRow = typeof distractionTargets.$inferSelect;
export type PresetRow = typeof presets.$inferSelect;
type Tx = Parameters<Parameters<Database['transaction']>[0]>[0];
type TargetInsert = Omit<typeof distractionTargets.$inferInsert, 'userId'>;
type Patch = Partial<Pick<TargetRow, 'category' | 'blockInFocusMode' | 'blockUntilDailyGoal'>>;

@Injectable()
export class DistractionTargetsRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  /** Serialize all quota-consuming writes for this owner (even when their target list is empty).
   * NO KEY UPDATE does not block unrelated foreign-key inserts referencing the same user.
   */
  withOwnerLock<T>(userId: string, work: (tx: Tx) => Promise<T>): Promise<T> {
    return this.db.transaction(async (tx) => {
      const [owner] = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, userId))
        .for('no key update');
      if (!owner) throw new AppException('NOT_FOUND');
      return work(tx);
    });
  }
  list(userId: string, cx: Database | Tx = this.db): Promise<TargetRow[]> {
    return cx
      .select()
      .from(distractionTargets)
      .where(eq(distractionTargets.userId, userId))
      .orderBy(asc(distractionTargets.createdAt), asc(distractionTargets.id));
  }
  insert(userId: string, values: TargetInsert[], tx: Tx): Promise<TargetRow[]> {
    return tx
      .insert(distractionTargets)
      .values(values.map((value) => ({ ...value, userId })))
      .returning();
  }
  async update(userId: string, id: string, patch: Patch, now: Date) {
    const [row] = await this.db
      .update(distractionTargets)
      .set({ ...patch, updatedAt: now })
      .where(and(eq(distractionTargets.userId, userId), eq(distractionTargets.id, id)))
      .returning();
    return row;
  }
  async remove(userId: string, id: string) {
    const [row] = await this.db
      .delete(distractionTargets)
      .where(and(eq(distractionTargets.userId, userId), eq(distractionTargets.id, id)))
      .returning({ id: distractionTargets.id });
    return row !== undefined;
  }
  /** These are global catalog rows. Hold a shared lock while taking the independent copy. */
  async activePreset(id: string, tx: Tx) {
    const [row] = await tx
      .select()
      .from(presets)
      .where(and(eq(presets.id, id), eq(presets.isActive, true)))
      .for('share');
    return row;
  }
  listActivePresets(
    kind: PresetRow['kind'] | undefined,
    allowAndroid: boolean,
  ): Promise<PresetRow[]> {
    return this.db
      .select()
      .from(presets)
      .where(
        and(
          eq(presets.isActive, true),
          kind ? eq(presets.kind, kind) : undefined,
          allowAndroid ? undefined : notInArray(presets.kind, [...ANDROID_PRESET_KINDS]),
        ),
      )
      .orderBy(asc(presets.sortOrder), asc(presets.key));
  }
}
