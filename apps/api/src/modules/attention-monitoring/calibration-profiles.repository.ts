import { Inject, Injectable } from '@nestjs/common';
import { and, asc, count, eq, ne } from 'drizzle-orm';
import { calibrationProfiles, users, type Database } from '@fokuslah/db';
import { DB } from '../../infrastructure/database/database.module';
import { AppException } from '../../common/errors/app.exception';

export type ProfileRow = typeof calibrationProfiles.$inferSelect;
type Tx = Parameters<Parameters<Database['transaction']>[0]>[0];

@Injectable()
export class CalibrationProfilesRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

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

  list(userId: string, cx: Database | Tx = this.db): Promise<ProfileRow[]> {
    return cx
      .select()
      .from(calibrationProfiles)
      .where(eq(calibrationProfiles.userId, userId))
      .orderBy(asc(calibrationProfiles.createdAt), asc(calibrationProfiles.id));
  }

  async countByUser(userId: string, cx: Database | Tx = this.db): Promise<number> {
    const [row] = await cx
      .select({ n: count() })
      .from(calibrationProfiles)
      .where(eq(calibrationProfiles.userId, userId));
    return row?.n ?? 0;
  }

  async insert(
    userId: string,
    values: Omit<typeof calibrationProfiles.$inferInsert, 'userId'>,
    tx: Tx,
  ): Promise<ProfileRow> {
    const [row] = await tx
      .insert(calibrationProfiles)
      .values({ ...values, userId })
      .returning();
    if (!row) throw new AppException('INTERNAL_ERROR');
    return row;
  }

  async clearDefault(userId: string, cameraSource: ProfileRow['cameraSource'], tx: Tx) {
    await tx
      .update(calibrationProfiles)
      .set({ isDefault: false })
      .where(
        and(
          eq(calibrationProfiles.userId, userId),
          eq(calibrationProfiles.cameraSource, cameraSource),
          eq(calibrationProfiles.isDefault, true),
        ),
      );
  }

  async findOwned(userId: string, id: string): Promise<ProfileRow | undefined> {
    const [row] = await this.db
      .select()
      .from(calibrationProfiles)
      .where(and(eq(calibrationProfiles.userId, userId), eq(calibrationProfiles.id, id)))
      .limit(1);
    return row;
  }

  async update(
    userId: string,
    id: string,
    patch: Partial<typeof calibrationProfiles.$inferInsert>,
    now: Date,
  ): Promise<ProfileRow | undefined> {
    const [row] = await this.db
      .update(calibrationProfiles)
      .set({ ...patch, updatedAt: now })
      .where(and(eq(calibrationProfiles.userId, userId), eq(calibrationProfiles.id, id)))
      .returning();
    return row;
  }

  async remove(userId: string, id: string): Promise<boolean> {
    const [row] = await this.db
      .delete(calibrationProfiles)
      .where(and(eq(calibrationProfiles.userId, userId), eq(calibrationProfiles.id, id)))
      .returning({ id: calibrationProfiles.id });
    return row !== undefined;
  }

  async nameExists(
    userId: string,
    name: string,
    excludeId?: string,
    cx: Database | Tx = this.db,
  ): Promise<boolean> {
    const conditions = [
      eq(calibrationProfiles.userId, userId),
      eq(calibrationProfiles.name, name),
    ];
    if (excludeId) {
      conditions.push(ne(calibrationProfiles.id, excludeId));
    }
    const [row] = await cx
      .select({ id: calibrationProfiles.id })
      .from(calibrationProfiles)
      .where(and(...conditions))
      .limit(1);
    return row !== undefined;
  }
}
