import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import {
  SESSION_ABANDON_HOURS,
  SESSION_HOST_LOST_SECONDS,
  SESSION_MAX_HOURS,
} from '@fokuslah/shared';
import { Clock } from '../../common/clock/clock';
import { API_ENV, type ApiEnv } from '../../config/env';
import { FocusSessionsRepository } from './focus-sessions.repository';
import { FocusSessionsService } from './focus-sessions.service';

const HOUR_MS = 60 * 60 * 1000;
/** BR-SES-06: the job scans every 30 s; an in-process timer is proportionate to one query. */
export const SESSION_WATCHDOG_INTERVAL_MS = 30_000;

/**
 * `session-watchdog` (FR-SES-06). The scan is a plain interval guarded by
 * `WORKERS_ENABLED` rather than a BullMQ repeatable job: it only runs one
 * indexed query and avoids a second Redis worker for P1.
 */
@Injectable()
export class SessionWatchdogService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(SessionWatchdogService.name);
  private timer?: ReturnType<typeof setInterval>;

  constructor(
    private readonly repository: FocusSessionsRepository,
    private readonly sessions: FocusSessionsService,
    private readonly clock: Clock,
    @Inject(API_ENV) private readonly env: ApiEnv,
  ) {}

  onApplicationBootstrap(): void {
    if (!this.env.WORKERS_ENABLED || this.env.OPENAPI_GENERATE) return;
    this.timer = setInterval(() => {
      void this.run().catch(() => this.logger.error('Session watchdog scan failed'));
    }, SESSION_WATCHDOG_INTERVAL_MS);
    this.timer.unref?.();
  }

  onApplicationShutdown(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /**
   * BR-SES-14: RUNNING/AUTO_PAUSED with no heartbeat for 120 s → HOST_LOST.
   * BR-SES-15/16: 6 h without heartbeat or command, or 12 h wall clock → ABANDONED.
   */
  async run(now: Date = this.clock.now()): Promise<void> {
    const rows = await this.repository.activeSessions();
    for (const row of rows) {
      const startedAt = row.startedAt.getTime();
      // BR-SES-14: only heartbeats keep a running session alive.
      const lastHeartbeat = Math.max(startedAt, row.lastHeartbeatAt?.getTime() ?? 0);
      // BR-SES-15: commands also count as activity for the 6 h abandon rule.
      const lastActivity = Math.max(lastHeartbeat, row.updatedAt.getTime());

      if (now.getTime() - startedAt >= SESSION_MAX_HOURS * HOUR_MS) {
        await this.sessions.applyAbandoned(row.userId, row.id, now);
        continue;
      }

      if (
        (row.runState === 'RUNNING' || row.runState === 'AUTO_PAUSED') &&
        now.getTime() - lastHeartbeat >= SESSION_HOST_LOST_SECONDS * 1000
      ) {
        await this.sessions.applyHostLost(row.userId, row.id, new Date(lastHeartbeat));
      }

      if (now.getTime() - lastActivity >= SESSION_ABANDON_HOURS * HOUR_MS) {
        await this.sessions.applyAbandoned(row.userId, row.id, now);
      }
    }
  }
}
