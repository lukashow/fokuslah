import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { TASK_BLOCK_MISSED_AFTER_MINUTES } from '@fokuslah/shared';
import { API_ENV, type ApiEnv } from '../../config/env';
import { RealtimeEmitter } from '../../infrastructure/realtime/realtime-emitter';
import { Clock } from '../../common/clock/clock';
import { NotificationsService } from '../notifications/notifications.service';
import { CalendarRepository } from './calendar.repository';
import { CalendarScheduleQueue } from './calendar-schedule.queue';
import { localDateOf } from './scheduling/time';

export const TASK_BLOCK_MISSED_INTERVAL_MS = 15 * 60 * 1000;
export const TASK_BLOCK_REMINDER_INTERVAL_MS = 60 * 1000;
/** FR-CAL-07: remind five minutes before the block, allowing a one-minute tick window. */
const REMINDER_FROM_MINUTES = 4;
const REMINDER_TO_MINUTES = 6;

/**
 * `task-blocks-missed` (every 15 min) and `block-reminders` (every minute).
 * Both are plain intervals guarded by `WORKERS_ENABLED`, following the
 * session-watchdog precedent: one indexed query each, no second worker.
 */
@Injectable()
export class TaskBlockJobsService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(TaskBlockJobsService.name);
  private missedTimer?: ReturnType<typeof setInterval>;
  private reminderTimer?: ReturnType<typeof setInterval>;

  constructor(
    private readonly repository: CalendarRepository,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeEmitter,
    private readonly schedule: CalendarScheduleQueue,
    private readonly clock: Clock,
    @Inject(API_ENV) private readonly env: ApiEnv,
  ) {}

  onApplicationBootstrap(): void {
    if (!this.env.WORKERS_ENABLED || this.env.OPENAPI_GENERATE) return;
    this.missedTimer = setInterval(() => {
      void this.runMissed().catch(() => this.logger.error('Task block missed scan failed'));
    }, TASK_BLOCK_MISSED_INTERVAL_MS);
    this.reminderTimer = setInterval(() => {
      void this.runReminders().catch(() => this.logger.error('Task block reminder scan failed'));
    }, TASK_BLOCK_REMINDER_INTERVAL_MS);
    this.missedTimer.unref?.();
    this.reminderTimer.unref?.();
  }

  onApplicationShutdown(): void {
    if (this.missedTimer) clearInterval(this.missedTimer);
    if (this.reminderTimer) clearInterval(this.reminderTimer);
  }

  /** BR-CAL-08: a PLANNED block whose end is more than 60 minutes past becomes MISSED. */
  async runMissed(now: Date = this.clock.now()): Promise<number> {
    const cutoff = new Date(now.getTime() - TASK_BLOCK_MISSED_AFTER_MINUTES * 60_000);
    const rows = await this.repository.markMissedTaskBlocks(cutoff);
    const byUser = new Map<string, { from: Date; to: Date }>();
    for (const row of rows) {
      const current = byUser.get(row.userId);
      byUser.set(row.userId, {
        from: current && current.from < row.startsAt ? current.from : row.startsAt,
        to: current && current.to > row.endsAt ? current.to : row.endsAt,
      });
    }
    for (const [userId, range] of byUser) {
      const timezone = (await this.repository.preferences(userId))?.timezone ?? 'UTC';
      this.realtime.toUser(userId, 'calendar:updated', {
        from: localDateOf(range.from, timezone),
        to: localDateOf(range.to, timezone),
        reason: 'STATUS',
      });
      await this.schedule.schedule(userId);
    }
    return rows.length;
  }

  /** FR-CAL-07: notify five minutes before a PLANNED block when no session is active. */
  async runReminders(now: Date = this.clock.now()): Promise<void> {
    const from = new Date(now.getTime() + REMINDER_FROM_MINUTES * 60_000);
    const to = new Date(now.getTime() + REMINDER_TO_MINUTES * 60_000);
    const blocks = await this.repository.listTaskBlocksStartingBetween(from, to);
    for (const block of blocks) {
      try {
        if (await this.repository.hasActiveSession(block.userId)) continue;
        await this.notifications.notify({
          userId: block.userId,
          type: 'TASK_BLOCK_STARTING',
          params: { taskBlockId: block.id, taskId: block.taskId, taskTitle: block.taskTitle },
        });
      } catch (error) {
        this.logger.warn(`Task block reminder skipped for ${block.id}: ${String(error)}`);
      }
    }
  }
}
