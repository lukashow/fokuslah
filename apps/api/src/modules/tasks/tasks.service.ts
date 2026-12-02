import { Injectable } from '@nestjs/common';
import { TASK_ACTIVE_MAX } from '@fokuslah/shared';
import type {
  CreateTaskInput,
  Task,
  TaskDetail,
  TaskListQuery,
  SessionTaskPanel,
  UpdateTaskInput,
} from '@fokuslah/schemas';
import { AppException } from '../../common/errors/app.exception';
import { Clock } from '../../common/clock/clock';
import { RealtimeEmitter } from '../../infrastructure/realtime/realtime-emitter';
import { TasksRepository, type TaskRow } from './tasks.repository';

/** Local calendar date in the user's timezone (BR-GEN-03). */
function localDateIn(timeZone: string, now: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

@Injectable()
export class TasksService {
  constructor(
    private readonly repository: TasksRepository,
    private readonly clock: Clock,
    private readonly realtime: RealtimeEmitter,
  ) {}

  async list(userId: string, query: TaskListQuery) {
    const today = await this.today(userId);
    const { items, total } = await this.repository.list(userId, { ...query, today });
    return {
      items: items.map((item) => this.toTask(item)),
      page: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  }

  async create(userId: string, input: CreateTaskInput): Promise<Task> {
    const active = await this.repository.countActive(userId);
    if (active >= TASK_ACTIVE_MAX) throw new AppException('TASK_LIMIT');
    if (input.createdInSessionId) {
      const owned = await this.repository.ownsSession(userId, input.createdInSessionId);
      if (!owned) throw new AppException('SESSION_NOT_FOUND');
    }
    const row = await this.repository.create(userId, input);
    return this.toTask(row);
  }

  async detail(userId: string, id: string): Promise<TaskDetail> {
    const row = await this.requireTask(userId, id);
    const [sessions, blocks] = await Promise.all([
      this.repository.detailSessions(userId, id),
      this.repository.detailBlocks(userId, id),
    ]);
    return {
      task: this.toTask(row),
      sessions: sessions.map((session) => ({
        sessionId: session.sessionId,
        startedAt: session.startedAt,
        focusSeconds: session.focusSeconds,
        productiveSeconds: session.productiveSeconds,
      })),
      taskBlocks: blocks.map((block) => ({
        id: block.id,
        startsAt: block.startsAt,
        endsAt: block.endsAt,
        status: block.status,
      })),
    } as unknown as TaskDetail;
  }

  async update(userId: string, id: string, patch: UpdateTaskInput): Promise<Task> {
    const current = await this.requireTask(userId, id);
    // BR-TLS-03: leaving DRAFT is reserved for the P3 acceptance flow; the schema
    // already rejects writing DRAFT from a normal client.
    if (current.status === 'DRAFT' && patch.status) {
      throw new AppException('TASK_INVALID_STATUS');
    }
    const now = this.clock.now();
    const completedAt =
      patch.status === 'DONE' ? (current.completedAt ?? now) : patch.status ? null : undefined;
    const row = await this.repository.update(userId, id, {
      ...patch,
      ...(completedAt === undefined ? {} : { completedAt }),
    });
    if (!row) throw new AppException('TASK_NOT_FOUND');
    // BR-CAL-08: completing a task cancels its future planned blocks.
    if (patch.status === 'DONE' && current.status !== 'DONE') {
      const cancelled = await this.repository.cancelFutureBlocks(userId, id, now);
      if (cancelled.length > 0) {
        // FR-CAL-08: open calendar clients refetch the affected day range.
        const timeZone = (await this.repository.userTimezone(userId)) ?? 'UTC';
        const from = new Date(Math.min(...cancelled.map((block) => block.startsAt.getTime())));
        const to = new Date(Math.max(...cancelled.map((block) => block.endsAt.getTime())));
        this.realtime.toUser(userId, 'calendar:updated', {
          from: localDateIn(timeZone, from),
          to: localDateIn(timeZone, to),
          reason: 'STATUS',
        });
      }
    }
    return this.toTask(row);
  }

  async remove(userId: string, id: string): Promise<void> {
    await this.requireTask(userId, id);
    const removed = await this.repository.delete(userId, id, this.clock.now());
    if (!removed) throw new AppException('TASK_NOT_FOUND');
  }

  async reorder(userId: string, ids: string[]): Promise<void> {
    if (new Set(ids).size !== ids.length) throw new AppException('VALIDATION_FAILED');
    const reordered = await this.repository.reorder(userId, ids);
    if (!reordered) throw new AppException('TASK_NOT_FOUND');
  }

  /** FR-TLS-05a: selected tasks first, then due/overdue and top undated, deduplicated. */
  async panel(userId: string, sessionId: string): Promise<SessionTaskPanel> {
    const selected = await this.repository.panelSelected(userId, sessionId);
    if (!selected) throw new AppException('SESSION_NOT_FOUND');
    const today = await this.today(userId);
    const [due, undated] = await Promise.all([
      this.repository.panelDue(userId, today),
      this.repository.panelUndated(userId),
    ]);
    const selectedIds = new Set(selected.selected.map((task) => task.id));
    const summary = (row: TaskRow) => ({
      id: row.id,
      title: row.title,
      status: row.status,
      priority: row.priority,
      dueDate: row.dueDate,
    });
    const dedupe = (rows: TaskRow[]) => rows.filter((row) => !selectedIds.has(row.id)).map(summary);
    return {
      selected: selected.selected
        .filter((task) => Boolean(task.id))
        .sort(
          (a, b) =>
            Number(b.id === selected.currentTaskId) - Number(a.id === selected.currentTaskId),
        )
        .map((task) => ({ ...task, current: task.id === selected.currentTaskId })),
      dueTodayOrOverdue: dedupe(due),
      undated: dedupe(undated),
    };
  }

  private async requireTask(userId: string, id: string): Promise<TaskRow> {
    const row = await this.repository.findById(userId, id);
    if (!row) throw new AppException('TASK_NOT_FOUND');
    return row;
  }

  private async today(userId: string): Promise<string> {
    const timezone = await this.repository.userTimezone(userId);
    return localDateIn(timezone ?? 'UTC', this.clock.now());
  }

  private toTask(row: TaskRow): Task {
    return {
      id: row.id,
      title: row.title,
      notes: row.notes,
      status: row.status,
      priority: row.priority,
      dueDate: row.dueDate,
      estimatedMinutes: row.estimatedMinutes,
      sortOrder: row.sortOrder,
      productiveSecondsTotal: row.productiveSecondsTotal,
      completedAt: row.completedAt,
      createdInSessionId: row.createdInSessionId,
      createdAt: row.createdAt,
    } as unknown as Task;
  }
}
