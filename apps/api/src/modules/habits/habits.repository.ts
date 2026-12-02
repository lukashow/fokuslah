import { Inject, Injectable } from '@nestjs/common';
import { and, asc, count, eq, gte, inArray, isNull, lte, sql } from 'drizzle-orm';
import type { Weekday } from '@fokuslah/shared';
import { habitCheckIns, habits, userPreferences, type Database } from '@fokuslah/db';
import { DB } from '../../infrastructure/database/database.module';

export type HabitRow = typeof habits.$inferSelect;
export type HabitCheckInRow = typeof habitCheckIns.$inferSelect;

@Injectable()
export class HabitsRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  async userSettings(userId: string): Promise<{ timezone: string; weekStartsOn: Weekday } | undefined> {
    const [row] = await this.db
      .select({ timezone: userPreferences.timezone, weekStartsOn: userPreferences.weekStartsOn })
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId))
      .limit(1);
    return row;
  }

  async countActive(userId: string): Promise<number> {
    const [row] = await this.db
      .select({ total: count() })
      .from(habits)
      .where(and(eq(habits.userId, userId), isNull(habits.archivedAt)));
    return row?.total ?? 0;
  }

  async list(userId: string, includeArchived: boolean): Promise<HabitRow[]> {
    const filters = [eq(habits.userId, userId)];
    if (!includeArchived) filters.push(isNull(habits.archivedAt));
    return this.db
      .select()
      .from(habits)
      .where(and(...filters))
      .orderBy(asc(habits.createdAt), asc(habits.id));
  }

  async findById(userId: string, id: string): Promise<HabitRow | undefined> {
    const [row] = await this.db
      .select()
      .from(habits)
      .where(and(eq(habits.userId, userId), eq(habits.id, id)))
      .limit(1);
    return row;
  }

  async create(
    userId: string,
    data: Omit<typeof habits.$inferInsert, 'userId'>,
  ): Promise<HabitRow> {
    const [row] = await this.db
      .insert(habits)
      .values({ ...data, userId })
      .returning();
    return row;
  }

  async update(
    userId: string,
    id: string,
    patch: Partial<typeof habits.$inferInsert>,
  ): Promise<HabitRow | undefined> {
    const [row] = await this.db
      .update(habits)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(eq(habits.userId, userId), eq(habits.id, id)))
      .returning();
    return row;
  }

  async delete(userId: string, id: string): Promise<boolean> {
    const rows = await this.db
      .delete(habits)
      .where(and(eq(habits.userId, userId), eq(habits.id, id)))
      .returning({ id: habits.id });
    return rows.length > 0;
  }

  /** All check-ins for the given habits, used to compute streaks and progress. */
  async allCheckIns(habitIds: string[]): Promise<HabitCheckInRow[]> {
    if (habitIds.length === 0) return [];
    return this.db
      .select()
      .from(habitCheckIns)
      .where(inArray(habitCheckIns.habitId, habitIds))
      .orderBy(asc(habitCheckIns.localDate), asc(habitCheckIns.sequence));
  }

  async checkInsInRange(
    habitId: string,
    from: string,
    to: string,
  ): Promise<HabitCheckInRow[]> {
    return this.db
      .select()
      .from(habitCheckIns)
      .where(
        and(
          eq(habitCheckIns.habitId, habitId),
          gte(habitCheckIns.localDate, from),
          lte(habitCheckIns.localDate, to),
        ),
      )
      .orderBy(asc(habitCheckIns.localDate), asc(habitCheckIns.sequence));
  }

  async findByClientRequest(
    habitId: string,
    clientRequestId: string,
  ): Promise<HabitCheckInRow | undefined> {
    const [row] = await this.db
      .select()
      .from(habitCheckIns)
      .where(
        and(
          eq(habitCheckIns.habitId, habitId),
          eq(habitCheckIns.clientRequestId, clientRequestId),
        ),
      )
      .limit(1);
    return row;
  }

  async latestForDate(habitId: string, localDate: string): Promise<HabitCheckInRow | undefined> {
    const [row] = await this.db
      .select()
      .from(habitCheckIns)
      .where(and(eq(habitCheckIns.habitId, habitId), eq(habitCheckIns.localDate, localDate)))
      .orderBy(sql`${habitCheckIns.sequence} desc`)
      .limit(1);
    return row;
  }

  async nextSequence(habitId: string, localDate: string): Promise<number> {
    const [row] = await this.db
      .select({ value: sql<number>`coalesce(max(${habitCheckIns.sequence}), 0)::int` })
      .from(habitCheckIns)
      .where(and(eq(habitCheckIns.habitId, habitId), eq(habitCheckIns.localDate, localDate)));
    return (row?.value ?? 0) + 1;
  }

  async insertCheckIn(
    habitId: string,
    localDate: string,
    sequence: number,
    loggedAt: Date,
    clientRequestId: string | null,
  ): Promise<HabitCheckInRow> {
    const [row] = await this.db
      .insert(habitCheckIns)
      .values({ habitId, localDate, sequence, loggedAt, clientRequestId })
      .returning();
    return row;
  }

  async deleteCheckIn(id: string): Promise<void> {
    await this.db.delete(habitCheckIns).where(eq(habitCheckIns.id, id));
  }
}
