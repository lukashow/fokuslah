import { Inject, Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, gte, ilike, inArray, isNull, lte, ne, sql } from 'drizzle-orm';
import {
  focusSessionTasks,
  focusSessions,
  taskBlocks,
  tasks,
  userPreferences,
  type Database,
} from '@fokuslah/db';
import type { TaskStatus } from '@fokuslah/shared';
import type { TaskListQuery } from '@fokuslah/schemas';
import { DB } from '../../infrastructure/database/database.module';

export type TaskRow = typeof tasks.$inferSelect;

const ACTIVE_STATUSES: TaskStatus[] = ['TODO', 'IN_PROGRESS'];

@Injectable()
export class TasksRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  /** Only the timezone is needed here; feature modules never reuse another module's repository. */
  async userTimezone(userId: string): Promise<string | undefined> {
    const [row] = await this.db
      .select({ timezone: userPreferences.timezone })
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId))
      .limit(1);
    return row?.timezone;
  }

  async countActive(userId: string): Promise<number> {
    const [row] = await this.db
      .select({ total: count() })
      .from(tasks)
      .where(and(eq(tasks.userId, userId), ne(tasks.status, 'DONE')));
    return row?.total ?? 0;
  }

  async create(
    userId: string,
    data: {
      title: string;
      notes?: string | null;
      priority?: 'LOW' | 'MEDIUM' | 'HIGH';
      dueDate?: string | null;
      estimatedMinutes?: number | null;
      createdInSessionId?: string | null;
      status?: TaskStatus;
    },
  ): Promise<TaskRow> {
    const [max] = await this.db
      .select({ value: sql<number>`coalesce(max(${tasks.sortOrder}), 0)::int` })
      .from(tasks)
      .where(eq(tasks.userId, userId));
    const [row] = await this.db
      .insert(tasks)
      .values({
        userId,
        title: data.title,
        notes: data.notes ?? null,
        priority: data.priority ?? 'MEDIUM',
        dueDate: data.dueDate ?? null,
        estimatedMinutes: data.estimatedMinutes ?? null,
        createdInSessionId: data.createdInSessionId ?? null,
        status: data.status ?? 'TODO',
        sortOrder: (max?.value ?? 0) + 1000,
      })
      .returning();
    return row;
  }

  async findById(userId: string, id: string): Promise<TaskRow | undefined> {
    const [row] = await this.db
      .select()
      .from(tasks)
      .where(and(eq(tasks.userId, userId), eq(tasks.id, id)))
      .limit(1);
    return row;
  }

  async update(
    userId: string,
    id: string,
    patch: Partial<typeof tasks.$inferInsert>,
  ): Promise<TaskRow | undefined> {
    const [row] = await this.db
      .update(tasks)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(eq(tasks.userId, userId), eq(tasks.id, id)))
      .returning();
    return row;
  }

  /** BR-CAL-08: leaving TODO/IN_PROGRESS for DONE cancels future planned blocks. */
  async cancelFutureBlocks(
    userId: string,
    taskId: string,
    now: Date,
  ): Promise<{ startsAt: Date; endsAt: Date }[]> {
    return this.db
      .update(taskBlocks)
      .set({ status: 'CANCELLED', updatedAt: now })
      .where(
        and(
          eq(taskBlocks.userId, userId),
          eq(taskBlocks.taskId, taskId),
          eq(taskBlocks.status, 'PLANNED'),
          gte(taskBlocks.startsAt, now),
        ),
      )
      .returning({ startsAt: taskBlocks.startsAt, endsAt: taskBlocks.endsAt });
  }

  /** Delete keeps session snapshots and removes future planned blocks (FR-TLS-01). */
  async delete(userId: string, id: string, now: Date): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      await tx
        .delete(taskBlocks)
        .where(
          and(
            eq(taskBlocks.userId, userId),
            eq(taskBlocks.taskId, id),
            eq(taskBlocks.status, 'PLANNED'),
            gte(taskBlocks.startsAt, now),
          ),
        );
      const rows = await tx
        .delete(tasks)
        .where(and(eq(tasks.userId, userId), eq(tasks.id, id)))
        .returning({ id: tasks.id });
      return rows.length > 0;
    });
  }

  async list(
    userId: string,
    query: TaskListQuery & { today: string },
  ): Promise<{ items: TaskRow[]; total: number }> {
    const filters = [eq(tasks.userId, userId)];
    if (query.status) filters.push(eq(tasks.status, query.status));
    else filters.push(inArray(tasks.status, ACTIVE_STATUSES));
    switch (query.due) {
      case 'TODAY':
        filters.push(eq(tasks.dueDate, query.today));
        break;
      case 'OVERDUE':
        filters.push(lte(tasks.dueDate, query.today));
        filters.push(ne(tasks.dueDate, query.today));
        break;
      case 'UPCOMING':
        filters.push(gte(tasks.dueDate, query.today));
        filters.push(ne(tasks.dueDate, query.today));
        break;
      case 'NONE':
        filters.push(isNull(tasks.dueDate));
        break;
      default:
        break;
    }
    if (query.search) {
      // FR-TLS-03: a literal search never treats % or _ as wildcards.
      const escaped = query.search.replace(/[\\%_]/g, (character) => `\\${character}`);
      filters.push(ilike(tasks.title, `%${escaped}%`));
    }
    if (query.createdInSessionId)
      filters.push(eq(tasks.createdInSessionId, query.createdInSessionId));
    const where = and(...filters);
    const items = await this.db
      .select()
      .from(tasks)
      .where(where)
      .orderBy(asc(tasks.sortOrder), asc(tasks.createdAt))
      .limit(query.limit)
      .offset((query.page - 1) * query.limit);
    const [totals] = await this.db.select({ total: count() }).from(tasks).where(where);
    return { items, total: totals?.total ?? 0 };
  }

  /**
   * FR-TLS-02: the request is an ordered subset of the user's visible list.
   * Rebuild the *whole* order so tasks outside a filtered view keep their
   * relative position and never collide with the reordered ones.
   */
  async reorder(userId: string, ids: string[]): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const rows = await tx
        .select({ id: tasks.id })
        .from(tasks)
        .where(eq(tasks.userId, userId))
        .orderBy(asc(tasks.sortOrder), asc(tasks.createdAt));
      const existing = new Set(rows.map((row) => row.id));
      if (ids.length > existing.size || ids.some((id) => !existing.has(id))) return false;

      const requested = new Set(ids);
      const firstIndex = rows.findIndex((row) => requested.has(row.id));
      const order = rows.map((row) => row.id).filter((id) => !requested.has(id));
      order.splice(firstIndex < 0 ? order.length : firstIndex, 0, ...ids);

      const now = new Date();
      for (const [index, id] of order.entries()) {
        await tx
          .update(tasks)
          .set({ sortOrder: (index + 1) * 1000, updatedAt: now })
          .where(and(eq(tasks.userId, userId), eq(tasks.id, id)));
      }
      return true;
    });
  }

  async ownsSession(userId: string, sessionId: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: focusSessions.id })
      .from(focusSessions)
      .where(and(eq(focusSessions.userId, userId), eq(focusSessions.id, sessionId)))
      .limit(1);
    return Boolean(row);
  }

  async panelSelected(userId: string, sessionId: string) {
    const [session] = await this.db
      .select({ currentTaskId: focusSessions.currentTaskId })
      .from(focusSessions)
      .where(and(eq(focusSessions.userId, userId), eq(focusSessions.id, sessionId)))
      .limit(1);
    if (!session) return undefined;
    const rows = await this.db
      .select({
        id: tasks.id,
        title: focusSessionTasks.taskTitleSnapshot,
        status: tasks.status,
        priority: tasks.priority,
        dueDate: tasks.dueDate,
      })
      .from(focusSessionTasks)
      .leftJoin(tasks, eq(tasks.id, focusSessionTasks.taskId))
      .where(and(eq(focusSessionTasks.sessionId, sessionId), isNull(focusSessionTasks.removedAt)));
    return {
      currentTaskId: session.currentTaskId,
      selected: rows.map((row) => ({
        id: row.id ?? '',
        title: row.title,
        status: (row.status ?? 'TODO') as TaskStatus,
        priority: (row.priority ?? 'MEDIUM') as 'LOW' | 'MEDIUM' | 'HIGH',
        dueDate: row.dueDate ?? null,
      })),
    };
  }

  async panelDue(userId: string, today: string): Promise<TaskRow[]> {
    return this.db
      .select()
      .from(tasks)
      .where(
        and(
          eq(tasks.userId, userId),
          inArray(tasks.status, ACTIVE_STATUSES),
          lte(tasks.dueDate, today),
        ),
      )
      .orderBy(asc(tasks.dueDate), asc(tasks.sortOrder))
      .limit(20);
  }

  async panelUndated(userId: string): Promise<TaskRow[]> {
    return this.db
      .select()
      .from(tasks)
      .where(
        and(
          eq(tasks.userId, userId),
          inArray(tasks.status, ACTIVE_STATUSES),
          isNull(tasks.dueDate),
        ),
      )
      .orderBy(asc(tasks.sortOrder))
      .limit(10);
  }

  async detailSessions(userId: string, taskId: string) {
    return this.db
      .select({
        sessionId: focusSessions.id,
        startedAt: focusSessions.startedAt,
        focusSeconds: focusSessionTasks.focusSeconds,
        productiveSeconds: focusSessionTasks.productiveSeconds,
      })
      .from(focusSessionTasks)
      .innerJoin(focusSessions, eq(focusSessions.id, focusSessionTasks.sessionId))
      .where(and(eq(focusSessions.userId, userId), eq(focusSessionTasks.taskId, taskId)))
      .orderBy(desc(focusSessions.startedAt))
      .limit(20);
  }

  async detailBlocks(userId: string, taskId: string) {
    return this.db
      .select({
        id: taskBlocks.id,
        startsAt: taskBlocks.startsAt,
        endsAt: taskBlocks.endsAt,
        status: taskBlocks.status,
      })
      .from(taskBlocks)
      .where(and(eq(taskBlocks.userId, userId), eq(taskBlocks.taskId, taskId)))
      .orderBy(desc(taskBlocks.startsAt))
      .limit(20);
  }
}
