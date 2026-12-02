import { Inject, Injectable } from '@nestjs/common';
import { and, count, eq, inArray, sql } from 'drizzle-orm';
import { habitCheckIns, habits, hydrationLogs, userPreferences, type Database } from '@fokuslah/db';
import { DB } from '../../infrastructure/database/database.module';

export type HydrationLogRow = typeof hydrationLogs.$inferSelect;

@Injectable()
export class HydrationRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  async userTimezone(userId: string): Promise<string | undefined> {
    const [row] = await this.db
      .select({ timezone: userPreferences.timezone })
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId))
      .limit(1);
    return row?.timezone;
  }

  async create(
    userId: string,
    data: {
      habitCheckInId: string | null;
      loggedAt: Date;
      localDate: string;
      amountMl: number;
    },
  ): Promise<HydrationLogRow> {
    const [row] = await this.db
      .insert(hydrationLogs)
      .values({ ...data, userId })
      .returning();
    return row;
  }

  async summary(userId: string, localDate: string): Promise<{ totalMl: number; count: number }> {
    const [row] = await this.db
      .select({
        totalMl: sql<number>`coalesce(sum(${hydrationLogs.amountMl}), 0)::int`,
        count: count(),
      })
      .from(hydrationLogs)
      .where(and(eq(hydrationLogs.userId, userId), eq(hydrationLogs.localDate, localDate)));
    return { totalMl: row?.totalMl ?? 0, count: row?.count ?? 0 };
  }

  async findById(userId: string, id: string): Promise<HydrationLogRow | undefined> {
    const [row] = await this.db
      .select()
      .from(hydrationLogs)
      .where(and(eq(hydrationLogs.userId, userId), eq(hydrationLogs.id, id)))
      .limit(1);
    return row;
  }

  async delete(userId: string, id: string): Promise<boolean> {
    const rows = await this.db
      .delete(hydrationLogs)
      .where(and(eq(hydrationLogs.userId, userId), eq(hydrationLogs.id, id)))
      .returning({ id: hydrationLogs.id });
    return rows.length > 0;
  }

  /** Deleting the check-in cascades its hydration log. */
  async deleteLinkedCheckIn(userId: string, checkInId: string): Promise<boolean> {
    const rows = await this.db
      .delete(habitCheckIns)
      .where(
        and(
          eq(habitCheckIns.id, checkInId),
          inArray(
            habitCheckIns.habitId,
            this.db.select({ id: habits.id }).from(habits).where(eq(habits.userId, userId)),
          ),
        ),
      )
      .returning({ id: habitCheckIns.id });
    return rows.length > 0;
  }
}
