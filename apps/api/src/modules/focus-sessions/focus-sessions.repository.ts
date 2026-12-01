import { Inject, Injectable } from '@nestjs/common';
import type { FocusSessionListQuery, SessionEventPayload } from '@fokuslah/schemas';
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lte,
  ne,
  sql,
} from 'drizzle-orm';
import {
  calibrationProfiles,
  dailyStats,
  distractionEvents,
  focusSessionEvents,
  focusSessionTasks,
  focusSessions,
  productivityGoals,
  taskBlocks,
  tasks,
  userPreferences,
  type Database,
} from '@fokuslah/db';
import type { FocusSessionEventType, GoalPeriod, TaskStatus, Weekday } from '@fokuslah/shared';
import { DB } from '../../infrastructure/database/database.module';

export type FocusSessionRow = typeof focusSessions.$inferSelect;
export type FocusSessionEventRow = typeof focusSessionEvents.$inferSelect;
export type FocusSessionTaskRow = typeof focusSessionTasks.$inferSelect;
export type DistractionRow = typeof distractionEvents.$inferSelect;
export type TaskRow = typeof tasks.$inferSelect;
export type TaskBlockRow = typeof taskBlocks.$inferSelect;

/** A transaction handle from `db.transaction` (repository methods take it when locking). */
export type SessionTx = Parameters<Parameters<Database['transaction']>[0]>[0];
export type Executor = Database | SessionTx;

export interface SessionPreferences {
  timezone: string;
  weekStartsOn: Weekday;
  monitoringConsentAt: Date | null;
  screenConsentAt: Date | null;
}

export interface DistractionUpsert {
  id: string;
  kind: 'VIOLATION' | 'INTERCEPT';
  source: (typeof distractionEvents.$inferInsert)['source'];
  startedAt: Date;
  endedAt: Date | null;
  endReason: (typeof distractionEvents.$inferInsert)['endReason'];
  category: (typeof distractionEvents.$inferInsert)['category'];
  target: string | null;
  platform: (typeof distractionEvents.$inferInsert)['platform'];
}

@Injectable()
export class FocusSessionsRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  async transaction<T>(run: (tx: SessionTx) => Promise<T>): Promise<T> {
    return this.db.transaction(run);
  }

  async findActive(userId: string): Promise<FocusSessionRow | undefined> {
    const [row] = await this.db
      .select()
      .from(focusSessions)
      .where(and(eq(focusSessions.userId, userId), eq(focusSessions.status, 'ACTIVE')))
      .limit(1);
    return row;
  }

  async findById(userId: string, id: string): Promise<FocusSessionRow | undefined> {
    const [row] = await this.db
      .select()
      .from(focusSessions)
      .where(and(eq(focusSessions.userId, userId), eq(focusSessions.id, id)))
      .limit(1);
    return row;
  }

  /** FR-SES-03 / BR-SES-03: the row lock serialises commands for one session. */
  async lockSession(
    tx: SessionTx,
    userId: string,
    id: string,
  ): Promise<FocusSessionRow | undefined> {
    const rows = await tx
      .select()
      .from(focusSessions)
      .where(and(eq(focusSessions.userId, userId), eq(focusSessions.id, id)))
      .for('update');
    return rows[0];
  }

  async insertSession(
    tx: SessionTx,
    values: typeof focusSessions.$inferInsert,
  ): Promise<FocusSessionRow> {
    const [row] = await tx.insert(focusSessions).values(values).returning();
    return row;
  }

  async updateSession(
    tx: SessionTx,
    userId: string,
    id: string,
    patch: Partial<typeof focusSessions.$inferInsert>,
    now: Date,
  ): Promise<FocusSessionRow> {
    const [row] = await tx
      .update(focusSessions)
      .set({ ...patch, updatedAt: now })
      .where(and(eq(focusSessions.userId, userId), eq(focusSessions.id, id)))
      .returning();
    return row;
  }

  async listEvents(executor: Executor, sessionId: string): Promise<FocusSessionEventRow[]> {
    return executor
      .select()
      .from(focusSessionEvents)
      .where(eq(focusSessionEvents.sessionId, sessionId))
      .orderBy(asc(focusSessionEvents.occurredAt), asc(focusSessionEvents.createdAt));
  }

  async insertEvent(
    tx: SessionTx,
    sessionId: string,
    type: FocusSessionEventType,
    occurredAt: Date,
    payload: SessionEventPayload,
  ): Promise<void> {
    await tx.insert(focusSessionEvents).values({ sessionId, type, occurredAt, payload });
  }

  async listSessionTasks(executor: Executor, sessionId: string): Promise<FocusSessionTaskRow[]> {
    return executor
      .select()
      .from(focusSessionTasks)
      .where(eq(focusSessionTasks.sessionId, sessionId))
      .orderBy(asc(focusSessionTasks.addedAt), asc(focusSessionTasks.createdAt));
  }

  /** Non-transaction reads for response building after a commit. */
  async sessionTasks(sessionId: string): Promise<FocusSessionTaskRow[]> {
    return this.listSessionTasks(this.db, sessionId);
  }

  async events(sessionId: string): Promise<FocusSessionEventRow[]> {
    return this.listEvents(this.db, sessionId);
  }

  async distractionsOf(sessionId: string): Promise<DistractionRow[]> {
    return this.listDistractions(this.db, sessionId);
  }

  async listDistractions(executor: Executor, sessionId: string): Promise<DistractionRow[]> {
    return executor
      .select()
      .from(distractionEvents)
      .where(eq(distractionEvents.sessionId, sessionId))
      .orderBy(asc(distractionEvents.startedAt));
  }

  async findTasksByIds(executor: Executor, userId: string, ids: string[]): Promise<TaskRow[]> {
    if (ids.length === 0) return [];
    return executor
      .select()
      .from(tasks)
      .where(and(eq(tasks.userId, userId), inArray(tasks.id, ids)));
  }

  async findTask(executor: Executor, userId: string, id: string): Promise<TaskRow | undefined> {
    const [row] = await executor
      .select()
      .from(tasks)
      .where(and(eq(tasks.userId, userId), eq(tasks.id, id)))
      .limit(1);
    return row;
  }

  /** Non-transaction variants used before a session row exists. */
  async availableTasks(userId: string, ids: string[]): Promise<TaskRow[]> {
    return this.findTasksByIds(this.db, userId, ids);
  }

  async taskById(userId: string, id: string): Promise<TaskRow | undefined> {
    return this.findTask(this.db, userId, id);
  }

  async taskBlockById(userId: string, id: string): Promise<TaskBlockRow | undefined> {
    return this.findTaskBlock(this.db, userId, id);
  }

  async findTaskBlock(
    executor: Executor,
    userId: string,
    id: string,
  ): Promise<TaskBlockRow | undefined> {
    const [row] = await executor
      .select()
      .from(taskBlocks)
      .where(and(eq(taskBlocks.userId, userId), eq(taskBlocks.id, id)))
      .limit(1);
    return row;
  }

  /** BR-SES-18/20a: keeps rows for removed tasks so their attributed time survives. */
  async replaceSessionTasks(
    tx: SessionTx,
    sessionId: string,
    selected: { taskId: string; title: string }[],
    now: Date,
  ): Promise<void> {
    const existing = await this.listSessionTasks(tx, sessionId);
    const selectedIds = new Set(selected.map((task) => task.taskId));
    for (const row of existing) {
      if (row.taskId && !selectedIds.has(row.taskId) && row.removedAt === null) {
        await tx
          .update(focusSessionTasks)
          .set({ removedAt: now, updatedAt: now })
          .where(eq(focusSessionTasks.id, row.id));
      }
    }
    for (const task of selected) {
      const row = existing.find((item) => item.taskId === task.taskId);
      if (row) {
        if (row.removedAt !== null || row.taskTitleSnapshot !== task.title) {
          await tx
            .update(focusSessionTasks)
            .set({ removedAt: null, taskTitleSnapshot: task.title, updatedAt: now })
            .where(eq(focusSessionTasks.id, row.id));
        }
        continue;
      }
      await tx.insert(focusSessionTasks).values({
        sessionId,
        taskId: task.taskId,
        taskTitleSnapshot: task.title,
        addedAt: now,
      });
    }
  }

  async addSessionTasks(
    executor: Executor,
    sessionId: string,
    selected: { taskId: string; title: string }[],
    now: Date,
  ): Promise<void> {
    if (selected.length === 0) return;
    await executor.insert(focusSessionTasks).values(
      selected.map((task) => ({
        sessionId,
        taskId: task.taskId,
        taskTitleSnapshot: task.title,
        addedAt: now,
      })),
    );
  }

  async closeOpenViolations(
    tx: SessionTx,
    sessionId: string,
    at: Date,
    endReason: 'SESSION_PAUSED' | 'PHASE_ENDED' | 'SESSION_ENDED',
  ): Promise<void> {
    await tx
      .update(distractionEvents)
      .set({ endedAt: at, endReason })
      .where(
        and(
          eq(distractionEvents.sessionId, sessionId),
          eq(distractionEvents.kind, 'VIOLATION'),
          isNull(distractionEvents.endedAt),
        ),
      );
  }

  async countOpenViolations(executor: Executor, sessionId: string): Promise<number> {
    const [row] = await executor
      .select({ total: count() })
      .from(distractionEvents)
      .where(
        and(
          eq(distractionEvents.sessionId, sessionId),
          eq(distractionEvents.kind, 'VIOLATION'),
          isNull(distractionEvents.endedAt),
        ),
      );
    return row?.total ?? 0;
  }

  /** FR-SES-07: idempotent upsert by client id, scoped to this session and owner. */
  async upsertDistractions(
    tx: SessionTx,
    userId: string,
    sessionId: string,
    events: DistractionUpsert[],
  ): Promise<number> {
    let accepted = 0;
    for (const event of events) {
      const inserted = await tx
        .insert(distractionEvents)
        .values({
          id: event.id,
          sessionId,
          userId,
          kind: event.kind,
          source: event.source,
          startedAt: event.startedAt,
          endedAt: event.endedAt,
          endReason: event.endReason,
          category: event.category,
          target: event.target,
          platform: event.platform,
        })
        .onConflictDoNothing({ target: distractionEvents.id })
        .returning({ id: distractionEvents.id });
      const updated =
        inserted.length > 0
          ? inserted
          : await tx
              .update(distractionEvents)
              .set({
                kind: event.kind,
                source: event.source,
                startedAt: event.startedAt,
                ...(event.endedAt ? { endedAt: event.endedAt, endReason: event.endReason } : {}),
                category: event.category,
                target: event.target,
                platform: event.platform,
              })
              .where(
                and(
                  eq(distractionEvents.id, event.id),
                  eq(distractionEvents.sessionId, sessionId),
                  eq(distractionEvents.userId, userId),
                ),
              )
              .returning({ id: distractionEvents.id });
      if (updated.length > 0) accepted += 1;
    }
    return accepted;
  }

  /** BR-PRD-11 / BR-SES-22: persisting per-task time for the session selection. */
  async setSessionTaskMetrics(
    tx: SessionTx,
    sessionId: string,
    perTask: { taskId: string; focusSeconds: number; productiveSeconds: number }[],
    now: Date,
  ): Promise<void> {
    for (const entry of perTask) {
      await tx
        .update(focusSessionTasks)
        .set({
          focusSeconds: entry.focusSeconds,
          productiveSeconds: entry.productiveSeconds,
          updatedAt: now,
        })
        .where(
          and(
            eq(focusSessionTasks.sessionId, sessionId),
            eq(focusSessionTasks.taskId, entry.taskId),
          ),
        );
    }
  }

  async incrementTaskProductiveSeconds(
    tx: SessionTx,
    userId: string,
    entries: { taskId: string; seconds: number }[],
    now: Date,
  ): Promise<void> {
    for (const entry of entries) {
      // BR-SES-22: late flushes can lower the final productive time.
      if (entry.seconds === 0) continue;
      await tx
        .update(tasks)
        .set({
          productiveSecondsTotal: sql`greatest(0, ${tasks.productiveSecondsTotal} + ${entry.seconds})`,
          updatedAt: now,
        })
        .where(and(eq(tasks.userId, userId), eq(tasks.id, entry.taskId)));
    }
  }

  /** FR-SES-01: the block links back to the session that started from it. */
  async linkTaskBlock(
    tx: SessionTx,
    userId: string,
    taskBlockId: string,
    sessionId: string,
    now: Date,
  ): Promise<void> {
    await tx
      .update(taskBlocks)
      .set({ focusSessionId: sessionId, updatedAt: now })
      .where(and(eq(taskBlocks.userId, userId), eq(taskBlocks.id, taskBlockId)));
  }

  /** BR-SES-04: auto-pause needs an open VIOLATION event of this session. */
  async findOpenViolation(
    tx: SessionTx,
    userId: string,
    sessionId: string,
    id: string,
  ): Promise<{ id: string } | undefined> {
    const [row] = await tx
      .select({ id: distractionEvents.id })
      .from(distractionEvents)
      .where(
        and(
          eq(distractionEvents.userId, userId),
          eq(distractionEvents.sessionId, sessionId),
          eq(distractionEvents.id, id),
          eq(distractionEvents.kind, 'VIOLATION'),
          isNull(distractionEvents.endedAt),
        ),
      )
      .limit(1);
    return row;
  }

  /** BR-SES-22: a COMPLETED session started from a block marks that block DONE. */
  async markTaskBlockDone(
    tx: SessionTx,
    userId: string,
    taskBlockId: string,
    now: Date,
  ): Promise<void> {
    await tx
      .update(taskBlocks)
      .set({ status: 'DONE', updatedAt: now })
      .where(
        and(
          eq(taskBlocks.userId, userId),
          eq(taskBlocks.id, taskBlockId),
          eq(taskBlocks.status, 'PLANNED'),
        ),
      );
  }

  /** FR-ANL-02: DailyStat is recomputed idempotently from ended sessions of one date. */
  async recomputeDailyStats(
    tx: SessionTx,
    userId: string,
    localDate: string,
    now: Date,
  ): Promise<void> {
    const [totals] = await tx
      .select({
        focusSeconds: sql<number>`coalesce(sum((${focusSessions.metrics}->>'focusSeconds')::int), 0)::int`,
        productiveSeconds: sql<number>`coalesce(sum((${focusSessions.metrics}->>'productiveSeconds')::int), 0)::int`,
        violationSeconds: sql<number>`coalesce(sum((${focusSessions.metrics}->>'violationSeconds')::int), 0)::int`,
        violationCount: sql<number>`coalesce(sum((${focusSessions.metrics}->>'violationCount')::int), 0)::int`,
        sessionsCompleted: sql<number>`count(*) filter (where ${focusSessions.status} = 'COMPLETED')::int`,
        sessionsAborted: sql<number>`count(*) filter (where ${focusSessions.status} = 'ABORTED')::int`,
        monitoredProductiveSeconds: sql<number>`coalesce(sum((${focusSessions.metrics}->>'productiveSeconds')::int) filter (where ${focusSessions.isMonitored}), 0)::int`,
      })
      .from(focusSessions)
      .where(
        and(
          eq(focusSessions.userId, userId),
          eq(focusSessions.localDate, localDate),
          ne(focusSessions.status, 'ACTIVE'),
          isNotNull(focusSessions.metrics),
        ),
      );
    const values = {
      focusSeconds: totals?.focusSeconds ?? 0,
      productiveSeconds: totals?.productiveSeconds ?? 0,
      violationSeconds: totals?.violationSeconds ?? 0,
      violationCount: totals?.violationCount ?? 0,
      sessionsCompleted: totals?.sessionsCompleted ?? 0,
      sessionsAborted: totals?.sessionsAborted ?? 0,
      monitoredProductiveSeconds: totals?.monitoredProductiveSeconds ?? 0,
    };
    await tx
      .insert(dailyStats)
      .values({ userId, localDate, ...values, updatedAt: now })
      .onConflictDoUpdate({
        target: [dailyStats.userId, dailyStats.localDate],
        set: { ...values, updatedAt: now },
      });
  }

  async listHistory(
    userId: string,
    query: FocusSessionListQuery,
  ): Promise<{ rows: FocusSessionRow[]; total: number }> {
    const filters = [eq(focusSessions.userId, userId)];
    if (query.from) filters.push(gte(focusSessions.localDate, query.from));
    if (query.to) filters.push(lte(focusSessions.localDate, query.to));
    if (query.category) filters.push(eq(focusSessions.category, query.category));
    if (query.status) filters.push(eq(focusSessions.status, query.status));
    const where = and(...filters);
    const rows = await this.db
      .select()
      .from(focusSessions)
      .where(where)
      .orderBy(desc(focusSessions.startedAt))
      .limit(query.limit)
      .offset((query.page - 1) * query.limit);
    const [totals] = await this.db.select({ total: count() }).from(focusSessions).where(where);
    return { rows, total: totals?.total ?? 0 };
  }

  async preferences(userId: string): Promise<SessionPreferences | undefined> {
    const [row] = await this.db
      .select({
        timezone: userPreferences.timezone,
        weekStartsOn: userPreferences.weekStartsOn,
        monitoringConsentAt: userPreferences.monitoringConsentAt,
        screenConsentAt: userPreferences.screenConsentAt,
      })
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId))
      .limit(1);
    return row;
  }

  async ownsCalibrationProfile(userId: string, id: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: calibrationProfiles.id })
      .from(calibrationProfiles)
      .where(and(eq(calibrationProfiles.userId, userId), eq(calibrationProfiles.id, id)))
      .limit(1);
    return Boolean(row);
  }

  /** Watchdog scan (BR-SES-14…16): system query, returns only active sessions. */
  async activeSessions(): Promise<FocusSessionRow[]> {
    return this.db
      .select()
      .from(focusSessions)
      .where(eq(focusSessions.status, 'ACTIVE'))
      .orderBy(asc(focusSessions.startedAt));
  }

  async completedTasks(
    userId: string,
    from: Date,
    to: Date,
  ): Promise<{ id: string; title: string; status: TaskStatus }[]> {
    return this.db
      .select({ id: tasks.id, title: tasks.title, status: tasks.status })
      .from(tasks)
      .where(
        and(
          eq(tasks.userId, userId),
          isNotNull(tasks.completedAt),
          gte(tasks.completedAt, from),
          lte(tasks.completedAt, to),
        ),
      )
      .orderBy(asc(tasks.completedAt));
  }

  async tasksCreatedInSession(
    userId: string,
    sessionId: string,
  ): Promise<{ id: string; title: string }[]> {
    return this.db
      .select({ id: tasks.id, title: tasks.title })
      .from(tasks)
      .where(and(eq(tasks.userId, userId), eq(tasks.createdInSessionId, sessionId)))
      .orderBy(asc(tasks.createdAt));
  }

  /** BR-GOAL-02: productive seconds per local date used for goal progress. */
  async sumProductiveSeconds(userId: string, startDate: string, endDate: string): Promise<number> {
    const [row] = await this.db
      .select({
        productive: sql<number>`coalesce(sum(${dailyStats.productiveSeconds}), 0)::int`,
      })
      .from(dailyStats)
      .where(
        and(
          eq(dailyStats.userId, userId),
          gte(dailyStats.localDate, startDate),
          lte(dailyStats.localDate, endDate),
        ),
      );
    return row?.productive ?? 0;
  }

  async goalTargets(userId: string): Promise<{ period: GoalPeriod; targetMinutes: number }[]> {
    return this.db
      .select({ period: productivityGoals.period, targetMinutes: productivityGoals.targetMinutes })
      .from(productivityGoals)
      .where(eq(productivityGoals.userId, userId));
  }
}
