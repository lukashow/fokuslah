import { Inject, Injectable } from '@nestjs/common';
import type { GoalPeriod, Weekday } from '@fokuslah/shared';
import { and, asc, eq, gte, inArray, isNotNull, lte, ne, notInArray, sql } from 'drizzle-orm';
import {
  dailyStats,
  distractionEvents,
  focusSessionEvents,
  focusSessionTasks,
  focusSessions,
  hourlyStats,
  productivityGoals,
  tasks,
  userPreferences,
  type Database,
} from '@fokuslah/db';
import { DB } from '../../infrastructure/database/database.module';

export type FocusSessionRow = typeof focusSessions.$inferSelect;
export type FocusSessionEventRow = typeof focusSessionEvents.$inferSelect;
export type DistractionRow = typeof distractionEvents.$inferSelect;
export type DailyStatRow = typeof dailyStats.$inferSelect;
export type HourlyStatRow = typeof hourlyStats.$inferSelect;

export type AnalyticsTx = Parameters<Parameters<Database['transaction']>[0]>[0];
export type AnalyticsExecutor = Database | AnalyticsTx;

export interface AnalyticsPreferences {
  timezone: string;
  weekStartsOn: Weekday;
}

export interface DailyTotals {
  focusSeconds: number;
  productiveSeconds: number;
  violationSeconds: number;
  violationCount: number;
  monitoredFocusSeconds: number;
  monitoredProductiveSeconds: number;
  sessionsCompleted: number;
  sessionsAborted: number;
}

export interface HourlyValue {
  hour: number;
  focusSeconds: number;
  productiveSeconds: number;
  violationSeconds: number;
  monitoredFocusSeconds: number;
  monitoredProductiveSeconds: number;
}

export interface TaskStatRow {
  taskId: string;
  title: string;
  status: (typeof tasks.$inferSelect)['status'];
  estimatedMinutes: number | null;
  focusSeconds: number;
  productiveSeconds: number;
}

export interface ViolationRow {
  kind: (typeof distractionEvents.$inferSelect)['kind'];
  source: (typeof distractionEvents.$inferSelect)['source'];
  category: (typeof distractionEvents.$inferSelect)['category'];
  target: string | null;
  startedAt: Date;
  endedAt: Date | null;
}

export interface GoalRow {
  period: GoalPeriod;
  targetMinutes: number;
}

@Injectable()
export class AnalyticsRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  async transaction<T>(run: (tx: AnalyticsTx) => Promise<T>): Promise<T> {
    return this.db.transaction(run);
  }

  async preferences(userId: string): Promise<AnalyticsPreferences | undefined> {
    const [row] = await this.db
      .select({ timezone: userPreferences.timezone, weekStartsOn: userPreferences.weekStartsOn })
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId))
      .limit(1);
    return row;
  }

  async goals(userId: string): Promise<GoalRow[]> {
    return this.db
      .select({ period: productivityGoals.period, targetMinutes: productivityGoals.targetMinutes })
      .from(productivityGoals)
      .where(eq(productivityGoals.userId, userId));
  }

  async dailyRows(userId: string, from: string, to: string): Promise<DailyStatRow[]> {
    return this.db
      .select()
      .from(dailyStats)
      .where(
        and(
          eq(dailyStats.userId, userId),
          gte(dailyStats.localDate, from),
          lte(dailyStats.localDate, to),
        ),
      )
      .orderBy(asc(dailyStats.localDate));
  }

  async hourlyRows(userId: string, from: string, to: string): Promise<HourlyStatRow[]> {
    return this.db
      .select()
      .from(hourlyStats)
      .where(
        and(
          eq(hourlyStats.userId, userId),
          gte(hourlyStats.localDate, from),
          lte(hourlyStats.localDate, to),
        ),
      )
      .orderBy(asc(hourlyStats.hour));
  }

  /**
   * FR-ANL-01/02: the stat recomputation reads the persisted metrics of the date
   * plus the event log (for hour distribution) inside one transaction.
   */
  async sessionsForDate(
    executor: AnalyticsExecutor,
    userId: string,
    localDate: string,
  ): Promise<FocusSessionRow[]> {
    return executor
      .select()
      .from(focusSessions)
      .where(
        and(
          eq(focusSessions.userId, userId),
          eq(focusSessions.localDate, localDate),
          ne(focusSessions.status, 'ACTIVE'),
          isNotNull(focusSessions.metrics),
        ),
      )
      .orderBy(asc(focusSessions.startedAt));
  }

  async listEvents(
    executor: AnalyticsExecutor,
    sessionId: string,
  ): Promise<FocusSessionEventRow[]> {
    return executor
      .select()
      .from(focusSessionEvents)
      .where(eq(focusSessionEvents.sessionId, sessionId))
      .orderBy(asc(focusSessionEvents.occurredAt));
  }

  async listDistractions(
    executor: AnalyticsExecutor,
    sessionId: string,
  ): Promise<DistractionRow[]> {
    return executor
      .select()
      .from(distractionEvents)
      .where(eq(distractionEvents.sessionId, sessionId))
      .orderBy(asc(distractionEvents.startedAt));
  }

  async eventsOf(sessionId: string): Promise<FocusSessionEventRow[]> {
    return this.listEvents(this.db, sessionId);
  }

  async distractionsOf(sessionId: string): Promise<DistractionRow[]> {
    return this.listDistractions(this.db, sessionId);
  }

  async endedSessions(userId: string, from: string, to: string): Promise<FocusSessionRow[]> {
    return this.db
      .select()
      .from(focusSessions)
      .where(
        and(
          eq(focusSessions.userId, userId),
          gte(focusSessions.localDate, from),
          lte(focusSessions.localDate, to),
          ne(focusSessions.status, 'ACTIVE'),
          isNotNull(focusSessions.metrics),
        ),
      )
      .orderBy(asc(focusSessions.startedAt));
  }

  async activeSession(userId: string): Promise<FocusSessionRow | undefined> {
    const [row] = await this.db
      .select()
      .from(focusSessions)
      .where(and(eq(focusSessions.userId, userId), eq(focusSessions.status, 'ACTIVE')))
      .limit(1);
    return row;
  }

  /** FR-ANL-06: raw distraction rows belong to ended sessions in the range. */
  async violations(userId: string, from: string, to: string): Promise<ViolationRow[]> {
    return this.db
      .select({
        kind: distractionEvents.kind,
        source: distractionEvents.source,
        category: distractionEvents.category,
        target: distractionEvents.target,
        startedAt: distractionEvents.startedAt,
        endedAt: distractionEvents.endedAt,
      })
      .from(distractionEvents)
      .innerJoin(focusSessions, eq(focusSessions.id, distractionEvents.sessionId))
      .where(
        and(
          eq(distractionEvents.userId, userId),
          gte(focusSessions.localDate, from),
          lte(focusSessions.localDate, to),
          ne(focusSessions.status, 'ACTIVE'),
          inArray(distractionEvents.kind, ['VIOLATION', 'INTERCEPT']),
        ),
      );
  }

  /** FR-ANL-10: per-task time comes from the persisted session-task attribution. */
  async taskRows(userId: string, from: string, to: string): Promise<TaskStatRow[]> {
    const rows = await this.db
      .select({
        taskId: focusSessionTasks.taskId,
        title: tasks.title,
        status: tasks.status,
        estimatedMinutes: tasks.estimatedMinutes,
        focusSeconds: focusSessionTasks.focusSeconds,
        productiveSeconds: focusSessionTasks.productiveSeconds,
      })
      .from(focusSessionTasks)
      .innerJoin(focusSessions, eq(focusSessions.id, focusSessionTasks.sessionId))
      .innerJoin(tasks, eq(tasks.id, focusSessionTasks.taskId))
      .where(
        and(
          eq(focusSessions.userId, userId),
          gte(focusSessions.localDate, from),
          lte(focusSessions.localDate, to),
          ne(focusSessions.status, 'ACTIVE'),
          isNotNull(focusSessionTasks.taskId),
        ),
      );
    return rows.filter((row): row is TaskStatRow & { taskId: string } => row.taskId !== null);
  }

  /**
   * FR-ANL-02: idempotent upsert in the caller's transaction. Upserting instead
   * of delete + insert also makes two concurrent recomputes for the same date
   * safe: the second waits for the first and then overwrites it.
   */
  async replaceStats(
    executor: AnalyticsExecutor,
    userId: string,
    localDate: string,
    daily: DailyTotals,
    hourly: HourlyValue[],
    now: Date,
  ): Promise<void> {
    await executor
      .insert(dailyStats)
      .values({ userId, localDate, ...daily, updatedAt: now })
      .onConflictDoUpdate({
        target: [dailyStats.userId, dailyStats.localDate],
        set: { ...daily, updatedAt: now },
      });
    const buckets = hourly.filter((bucket) => bucket.focusSeconds > 0);
    for (const bucket of buckets) {
      await executor
        .insert(hourlyStats)
        .values({ userId, localDate, ...bucket, updatedAt: now })
        .onConflictDoUpdate({
          target: [hourlyStats.userId, hourlyStats.localDate, hourlyStats.hour],
          set: {
            focusSeconds: bucket.focusSeconds,
            productiveSeconds: bucket.productiveSeconds,
            violationSeconds: bucket.violationSeconds,
            monitoredFocusSeconds: bucket.monitoredFocusSeconds,
            monitoredProductiveSeconds: bucket.monitoredProductiveSeconds,
            updatedAt: now,
          },
        });
    }
    // Remove buckets that no longer have focus time after the upserts, so a
    // concurrent recompute cannot collide with a delete of an uncommitted insert.
    const stale = and(
      eq(hourlyStats.userId, userId),
      eq(hourlyStats.localDate, localDate),
      buckets.length > 0
        ? notInArray(
            hourlyStats.hour,
            buckets.map((bucket) => bucket.hour),
          )
        : undefined,
    );
    if (stale) await executor.delete(hourlyStats).where(stale);
  }

  /** Ended monitored sessions for the insight guard window (FR-ANL-08). */
  async countMonitoredSessions(userId: string, from: string, to: string): Promise<number> {
    const [row] = await this.db
      .select({ value: sql<number>`count(*)::int` })
      .from(focusSessions)
      .where(
        and(
          eq(focusSessions.userId, userId),
          gte(focusSessions.localDate, from),
          lte(focusSessions.localDate, to),
          ne(focusSessions.status, 'ACTIVE'),
          eq(focusSessions.isMonitored, true),
        ),
      );
    return row?.value ?? 0;
  }
}
