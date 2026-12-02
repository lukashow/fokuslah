import { Inject, Injectable } from '@nestjs/common';
import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  gte,
  inArray,
  isNull,
  lt,
  lte,
  ne,
  or,
  sql,
} from 'drizzle-orm';
import {
  availabilityWindows,
  calendarEvents,
  fixedBlocks,
  flexibleBlocks,
  flexiblePlacements,
  focusSessions,
  taskBlocks,
  tasks,
  userPreferences,
  type Database,
} from '@fokuslah/db';
import type { Weekday } from '@fokuslah/shared';
import { DB } from '../../infrastructure/database/database.module';

export type AvailabilityRow = typeof availabilityWindows.$inferSelect;
export type FixedBlockRow = typeof fixedBlocks.$inferSelect;
export type FlexibleBlockRow = typeof flexibleBlocks.$inferSelect;
export type FlexiblePlacementRow = typeof flexiblePlacements.$inferSelect;
export type CalendarEventRow = typeof calendarEvents.$inferSelect;
export type TaskBlockRow = typeof taskBlocks.$inferSelect;
export type EndedSessionRow = typeof focusSessions.$inferSelect;
export type FixedBlockInsert = Omit<
  typeof fixedBlocks.$inferInsert,
  'userId' | 'id' | 'createdAt' | 'updatedAt'
>;
export type FlexibleBlockInsert = Omit<
  typeof flexibleBlocks.$inferInsert,
  'userId' | 'id' | 'createdAt' | 'updatedAt'
>;
export type CalendarEventInsert = Omit<
  typeof calendarEvents.$inferInsert,
  'userId' | 'id' | 'createdAt' | 'updatedAt'
>;

export interface CalendarPreferences {
  timezone: string;
  weekStartsOn: Weekday;
}

/** Owner-scoped persistence for the calendar module (AGENTS.md §0.6). */
@Injectable()
export class CalendarRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  async preferences(userId: string): Promise<CalendarPreferences | undefined> {
    const [row] = await this.db
      .select({ timezone: userPreferences.timezone, weekStartsOn: userPreferences.weekStartsOn })
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId))
      .limit(1);
    return row;
  }

  // ---- Availability -------------------------------------------------------

  async listAvailability(userId: string): Promise<AvailabilityRow[]> {
    return this.db
      .select()
      .from(availabilityWindows)
      .where(eq(availabilityWindows.userId, userId))
      .orderBy(asc(availabilityWindows.weekday), asc(availabilityWindows.startTime));
  }

  async countAvailability(userId: string): Promise<number> {
    const [row] = await this.db
      .select({ total: count() })
      .from(availabilityWindows)
      .where(eq(availabilityWindows.userId, userId));
    return row?.total ?? 0;
  }

  /** FR-CAL-03: the set is replaced as a whole in one transaction. */
  async replaceAvailability(
    userId: string,
    rows: readonly {
      weekday: Weekday;
      startTime: string;
      endTime: string;
      isPreferred: boolean;
      effectiveFrom: string | null;
      effectiveTo: string | null;
    }[],
  ): Promise<AvailabilityRow[]> {
    return this.db.transaction(async (tx) => {
      await tx.delete(availabilityWindows).where(eq(availabilityWindows.userId, userId));
      if (rows.length === 0) return [];
      return tx
        .insert(availabilityWindows)
        .values(rows.map((row) => ({ ...row, userId })))
        .returning();
    });
  }

  // ---- Fixed blocks -------------------------------------------------------

  async listFixedBlocks(userId: string): Promise<FixedBlockRow[]> {
    return this.db
      .select()
      .from(fixedBlocks)
      .where(eq(fixedBlocks.userId, userId))
      .orderBy(asc(fixedBlocks.createdAt));
  }

  async findFixedBlock(userId: string, id: string): Promise<FixedBlockRow | undefined> {
    const [row] = await this.db
      .select()
      .from(fixedBlocks)
      .where(and(eq(fixedBlocks.id, id), eq(fixedBlocks.userId, userId)))
      .limit(1);
    return row;
  }

  async countFixedBlocks(userId: string): Promise<number> {
    const [row] = await this.db
      .select({ total: count() })
      .from(fixedBlocks)
      .where(eq(fixedBlocks.userId, userId));
    return row?.total ?? 0;
  }

  async createFixedBlock(userId: string, data: FixedBlockInsert): Promise<FixedBlockRow> {
    const [row] = await this.db
      .insert(fixedBlocks)
      .values({ ...data, userId })
      .returning();
    return row;
  }

  async updateFixedBlock(
    userId: string,
    id: string,
    patch: Partial<Omit<FixedBlockRow, 'id' | 'userId' | 'createdAt' | 'updatedAt'>>,
  ): Promise<FixedBlockRow | undefined> {
    const [row] = await this.db
      .update(fixedBlocks)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(eq(fixedBlocks.id, id), eq(fixedBlocks.userId, userId)))
      .returning();
    return row;
  }

  async deleteFixedBlock(userId: string, id: string): Promise<boolean> {
    const rows = await this.db
      .delete(fixedBlocks)
      .where(and(eq(fixedBlocks.id, id), eq(fixedBlocks.userId, userId)))
      .returning({ id: fixedBlocks.id });
    return rows.length > 0;
  }

  // ---- Flexible blocks and placements ------------------------------------

  async listFlexibleBlocks(userId: string): Promise<FlexibleBlockRow[]> {
    return this.db
      .select()
      .from(flexibleBlocks)
      .where(eq(flexibleBlocks.userId, userId))
      .orderBy(asc(flexibleBlocks.createdAt));
  }

  async findFlexibleBlock(userId: string, id: string): Promise<FlexibleBlockRow | undefined> {
    const [row] = await this.db
      .select()
      .from(flexibleBlocks)
      .where(and(eq(flexibleBlocks.id, id), eq(flexibleBlocks.userId, userId)))
      .limit(1);
    return row;
  }

  async countFlexibleBlocks(userId: string): Promise<number> {
    const [row] = await this.db
      .select({ total: count() })
      .from(flexibleBlocks)
      .where(eq(flexibleBlocks.userId, userId));
    return row?.total ?? 0;
  }

  async createFlexibleBlock(userId: string, data: FlexibleBlockInsert): Promise<FlexibleBlockRow> {
    const [row] = await this.db
      .insert(flexibleBlocks)
      .values({ ...data, userId })
      .returning();
    return row;
  }

  async updateFlexibleBlock(
    userId: string,
    id: string,
    patch: Partial<Omit<FlexibleBlockRow, 'id' | 'userId' | 'createdAt' | 'updatedAt'>>,
  ): Promise<FlexibleBlockRow | undefined> {
    const [row] = await this.db
      .update(flexibleBlocks)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(eq(flexibleBlocks.id, id), eq(flexibleBlocks.userId, userId)))
      .returning();
    return row;
  }

  async deleteFlexibleBlock(userId: string, id: string): Promise<boolean> {
    const rows = await this.db
      .delete(flexibleBlocks)
      .where(and(eq(flexibleBlocks.id, id), eq(flexibleBlocks.userId, userId)))
      .returning({ id: flexibleBlocks.id });
    return rows.length > 0;
  }

  async listPlacementsBetween(
    userId: string,
    fromWeekStart: string,
    toWeekStart: string,
  ): Promise<FlexiblePlacementRow[]> {
    return this.db
      .select()
      .from(flexiblePlacements)
      .where(
        and(
          eq(flexiblePlacements.userId, userId),
          gte(flexiblePlacements.weekStart, fromWeekStart),
          lte(flexiblePlacements.weekStart, toWeekStart),
        ),
      )
      .orderBy(asc(flexiblePlacements.weekStart), asc(flexiblePlacements.occurrence));
  }

  async listPlacementsForBlocks(
    userId: string,
    blockIds: readonly string[],
    fromWeekStart: string,
    toWeekStart: string,
  ): Promise<FlexiblePlacementRow[]> {
    if (blockIds.length === 0) return [];
    return this.db
      .select()
      .from(flexiblePlacements)
      .where(
        and(
          eq(flexiblePlacements.userId, userId),
          inArray(flexiblePlacements.flexibleBlockId, [...blockIds]),
          gte(flexiblePlacements.weekStart, fromWeekStart),
          lte(flexiblePlacements.weekStart, toWeekStart),
        ),
      )
      .orderBy(asc(flexiblePlacements.weekStart), asc(flexiblePlacements.occurrence));
  }

  async findPlacement(userId: string, id: string): Promise<FlexiblePlacementRow | undefined> {
    const [row] = await this.db
      .select()
      .from(flexiblePlacements)
      .where(and(eq(flexiblePlacements.id, id), eq(flexiblePlacements.userId, userId)))
      .limit(1);
    return row;
  }

  async updatePlacement(
    userId: string,
    id: string,
    data: {
      startsAt: Date | null;
      endsAt: Date | null;
      placedBy: 'USER' | 'AUTO';
    },
  ): Promise<FlexiblePlacementRow | undefined> {
    const [row] = await this.db
      .update(flexiblePlacements)
      .set({ ...data, updatedAt: new Date() })
      .where(and(eq(flexiblePlacements.id, id), eq(flexiblePlacements.userId, userId)))
      .returning();
    return row;
  }

  async upsertAutoPlacements(
    userId: string,
    plans: readonly {
      flexibleBlockId: string;
      weekStart: string;
      occurrence: number;
      startsAt: Date | null;
      endsAt: Date | null;
    }[],
  ): Promise<void> {
    if (plans.length === 0) return;
    await this.db.transaction(async (tx) => {
      for (const plan of plans) {
        await tx
          .insert(flexiblePlacements)
          .values({
            userId,
            flexibleBlockId: plan.flexibleBlockId,
            weekStart: plan.weekStart,
            occurrence: plan.occurrence,
            startsAt: plan.startsAt,
            endsAt: plan.endsAt,
            placedBy: 'AUTO',
          })
          .onConflictDoUpdate({
            target: [
              flexiblePlacements.flexibleBlockId,
              flexiblePlacements.weekStart,
              flexiblePlacements.occurrence,
            ],
            set: {
              startsAt: plan.startsAt,
              endsAt: plan.endsAt,
              placedBy: 'AUTO',
              updatedAt: new Date(),
            },
          });
      }
    });
  }

  // ---- Calendar events ----------------------------------------------------

  async listEventsBetween(userId: string, from: Date, to: Date): Promise<CalendarEventRow[]> {
    return this.db
      .select()
      .from(calendarEvents)
      .where(
        and(
          eq(calendarEvents.userId, userId),
          lt(calendarEvents.startsAt, to),
          or(gte(calendarEvents.endsAt, from), isNull(calendarEvents.endsAt)),
        ),
      )
      .orderBy(asc(calendarEvents.startsAt));
  }

  async findEvent(userId: string, id: string): Promise<CalendarEventRow | undefined> {
    const [row] = await this.db
      .select()
      .from(calendarEvents)
      .where(and(eq(calendarEvents.id, id), eq(calendarEvents.userId, userId)))
      .limit(1);
    return row;
  }

  async createEvent(userId: string, data: CalendarEventInsert): Promise<CalendarEventRow> {
    const [row] = await this.db
      .insert(calendarEvents)
      .values({ ...data, userId })
      .returning();
    return row;
  }

  async updateEvent(
    userId: string,
    id: string,
    patch: Partial<Omit<CalendarEventRow, 'id' | 'userId' | 'createdAt' | 'updatedAt'>>,
  ): Promise<CalendarEventRow | undefined> {
    const [row] = await this.db
      .update(calendarEvents)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(eq(calendarEvents.id, id), eq(calendarEvents.userId, userId)))
      .returning();
    return row;
  }

  async deleteEvent(userId: string, id: string): Promise<boolean> {
    const rows = await this.db
      .delete(calendarEvents)
      .where(and(eq(calendarEvents.id, id), eq(calendarEvents.userId, userId)))
      .returning({ id: calendarEvents.id });
    return rows.length > 0;
  }

  async countdowns(userId: string, now: Date, limit: number): Promise<CalendarEventRow[]> {
    return this.db
      .select()
      .from(calendarEvents)
      .where(
        and(
          eq(calendarEvents.userId, userId),
          eq(calendarEvents.isCountdown, true),
          gte(calendarEvents.startsAt, now),
        ),
      )
      .orderBy(asc(calendarEvents.startsAt))
      .limit(limit);
  }

  // ---- Scheduling inputs and overlays ------------------------------------

  async listBusyEvents(userId: string, from: Date, to: Date): Promise<CalendarEventRow[]> {
    return this.db
      .select()
      .from(calendarEvents)
      .where(
        and(
          eq(calendarEvents.userId, userId),
          eq(calendarEvents.isBusy, true),
          lt(calendarEvents.startsAt, to),
          or(gte(calendarEvents.endsAt, from), isNull(calendarEvents.endsAt)),
        ),
      );
  }

  async listPlannedTaskBlocks(
    userId: string,
    from: Date,
    to: Date,
  ): Promise<(TaskBlockRow & { taskTitle: string })[]> {
    const rows = await this.db
      .select({
        block: taskBlocks,
        taskTitle: tasks.title,
      })
      .from(taskBlocks)
      .innerJoin(tasks, eq(tasks.id, taskBlocks.taskId))
      .where(
        and(
          eq(taskBlocks.userId, userId),
          eq(taskBlocks.status, 'PLANNED'),
          lt(taskBlocks.startsAt, to),
          gte(taskBlocks.endsAt, from),
        ),
      )
      .orderBy(asc(taskBlocks.startsAt));
    return rows.map((row) => ({ ...row.block, taskTitle: row.taskTitle }));
  }

  /** Every task block in the range for the calendar view (any status). */
  async listTaskBlocksBetween(
    userId: string,
    from: Date,
    to: Date,
  ): Promise<(TaskBlockRow & { taskTitle: string })[]> {
    const rows = await this.db
      .select({ block: taskBlocks, taskTitle: tasks.title })
      .from(taskBlocks)
      .innerJoin(tasks, eq(tasks.id, taskBlocks.taskId))
      .where(
        and(
          eq(taskBlocks.userId, userId),
          lt(taskBlocks.startsAt, to),
          gte(taskBlocks.endsAt, from),
        ),
      )
      .orderBy(asc(taskBlocks.startsAt));
    return rows.map((row) => ({ ...row.block, taskTitle: row.taskTitle }));
  }

  async listEndedSessions(userId: string, from: Date, to: Date): Promise<EndedSessionRow[]> {
    return this.db
      .select()
      .from(focusSessions)
      .where(
        and(
          eq(focusSessions.userId, userId),
          eq(focusSessions.status, 'COMPLETED'),
          gte(focusSessions.startedAt, from),
          lt(focusSessions.startedAt, to),
        ),
      )
      .orderBy(desc(focusSessions.startedAt));
  }

  /**
   * Users with at least one active flexible block. A missing preferences row
   * falls back to UTC/MONDAY in the scheduler, so this must not be an inner join.
   */
  async listSchedulingTargets(): Promise<
    { userId: string; timezone: string | null; weekStartsOn: Weekday | null }[]
  > {
    return this.db
      .selectDistinct({
        userId: flexibleBlocks.userId,
        timezone: userPreferences.timezone,
        weekStartsOn: userPreferences.weekStartsOn,
      })
      .from(flexibleBlocks)
      .leftJoin(userPreferences, eq(userPreferences.userId, flexibleBlocks.userId))
      .where(eq(flexibleBlocks.isActive, true));
  }

  // ---- Task blocks -------------------------------------------------------

  async findOwnedTask(
    userId: string,
    taskId: string,
  ): Promise<{ id: string; status: string } | undefined> {
    const [row] = await this.db
      .select({ id: tasks.id, status: tasks.status })
      .from(tasks)
      .where(and(eq(tasks.userId, userId), eq(tasks.id, taskId)))
      .limit(1);
    return row;
  }

  async findTaskBlock(userId: string, id: string): Promise<TaskBlockRow | undefined> {
    const [row] = await this.db
      .select()
      .from(taskBlocks)
      .where(and(eq(taskBlocks.userId, userId), eq(taskBlocks.id, id)))
      .limit(1);
    return row;
  }

  async createTaskBlock(
    userId: string,
    data: {
      taskId: string;
      startsAt: Date;
      endsAt: Date;
      outsideAvailability: boolean;
    },
  ): Promise<TaskBlockRow> {
    const [row] = await this.db
      .insert(taskBlocks)
      .values({
        userId,
        taskId: data.taskId,
        startsAt: data.startsAt,
        endsAt: data.endsAt,
        outsideAvailability: data.outsideAvailability,
        status: 'PLANNED',
        source: 'USER',
        isLocked: true,
      })
      .returning();
    return row;
  }

  async updateTaskBlock(
    userId: string,
    id: string,
    patch: Partial<
      Pick<TaskBlockRow, 'startsAt' | 'endsAt' | 'status' | 'outsideAvailability' | 'isLocked'>
    >,
  ): Promise<TaskBlockRow | undefined> {
    const [row] = await this.db
      .update(taskBlocks)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(eq(taskBlocks.userId, userId), eq(taskBlocks.id, id)))
      .returning();
    return row;
  }

  async deleteTaskBlock(userId: string, id: string): Promise<boolean> {
    const rows = await this.db
      .delete(taskBlocks)
      .where(and(eq(taskBlocks.userId, userId), eq(taskBlocks.id, id)))
      .returning({ id: taskBlocks.id });
    return rows.length > 0;
  }

  /** BR-CAL-04: PLANNED blocks of one user never overlap each other. */
  async findOverlappingPlannedBlock(
    userId: string,
    startsAt: Date,
    endsAt: Date,
    excludeId?: string,
  ): Promise<{ id: string } | undefined> {
    const filters = [
      eq(taskBlocks.userId, userId),
      eq(taskBlocks.status, 'PLANNED'),
      lt(taskBlocks.startsAt, endsAt),
      gt(taskBlocks.endsAt, startsAt),
    ];
    if (excludeId) filters.push(ne(taskBlocks.id, excludeId));
    const [row] = await this.db
      .select({ id: taskBlocks.id })
      .from(taskBlocks)
      .where(and(...filters))
      .limit(1);
    return row;
  }

  async hasActiveSession(userId: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: focusSessions.id })
      .from(focusSessions)
      .where(and(eq(focusSessions.userId, userId), eq(focusSessions.status, 'ACTIVE')))
      .limit(1);
    return row !== undefined;
  }

  /** BR-CAL-08: PLANNED blocks that ended more than 60 minutes ago become MISSED. */
  async markMissedTaskBlocks(
    cutoff: Date,
  ): Promise<{ id: string; userId: string; startsAt: Date; endsAt: Date }[]> {
    return this.db
      .update(taskBlocks)
      .set({ status: 'MISSED', updatedAt: new Date() })
      .where(
        and(
          eq(taskBlocks.status, 'PLANNED'),
          lt(taskBlocks.endsAt, cutoff),
          // A session still running from the block must not lose it to the sweep.
          sql`NOT EXISTS (
            SELECT 1 FROM focus_sessions fs
            WHERE fs.id = ${taskBlocks.focusSessionId} AND fs.status = 'ACTIVE'
          )`,
        ),
      )
      .returning({
        id: taskBlocks.id,
        userId: taskBlocks.userId,
        startsAt: taskBlocks.startsAt,
        endsAt: taskBlocks.endsAt,
      });
  }

  /** FR-CAL-07: PLANNED blocks starting in the reminder window, with their task title. */
  async listTaskBlocksStartingBetween(
    from: Date,
    to: Date,
  ): Promise<{ id: string; userId: string; taskId: string; taskTitle: string }[]> {
    return this.db
      .select({
        id: taskBlocks.id,
        userId: taskBlocks.userId,
        taskId: taskBlocks.taskId,
        taskTitle: tasks.title,
      })
      .from(taskBlocks)
      .innerJoin(tasks, eq(tasks.id, taskBlocks.taskId))
      .where(
        and(
          eq(taskBlocks.status, 'PLANNED'),
          gte(taskBlocks.startsAt, from),
          lt(taskBlocks.startsAt, to),
        ),
      );
  }

  /** Placements for one flexible block that start at or after `localDate` (future). */
  async deleteFuturePlacements(userId: string, flexibleBlockId: string, from: Date): Promise<void> {
    await this.db
      .delete(flexiblePlacements)
      .where(
        and(
          eq(flexiblePlacements.userId, userId),
          eq(flexiblePlacements.flexibleBlockId, flexibleBlockId),
          eq(flexiblePlacements.placedBy, 'AUTO'),
          or(gte(flexiblePlacements.startsAt, from), isNull(flexiblePlacements.startsAt)),
        ),
      );
  }
}
