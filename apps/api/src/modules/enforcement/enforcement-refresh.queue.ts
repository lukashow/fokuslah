import {
  Inject,
  Injectable,
  Logger,
  type OnModuleInit,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { Queue } from 'bullmq';
import type Redis from 'ioredis';
import { ENFORCEMENT_REFRESH_MINUTES } from '@fokuslah/shared';
import { Clock } from '../../common/clock/clock';
import { API_ENV, type ApiEnv } from '../../config/env';
import { REDIS } from '../../infrastructure/redis/redis.module';

export const MAINTENANCE = 'maintenance';
type RefreshJob = { owner?: string; sessionId?: string; version?: number };
@Injectable()
export class EnforcementRefreshQueue implements OnModuleInit, OnApplicationShutdown {
  private queue?: Queue<RefreshJob>;
  private readonly logger = new Logger(EnforcementRefreshQueue.name);
  constructor(
    @Inject(API_ENV) private readonly env: ApiEnv,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly clock: Clock,
  ) {}
  async onModuleInit() {
    if (
      (!this.env.FEATURE_BROWSER_ENFORCEMENT && !this.env.FEATURE_ENFORCEMENT) ||
      this.env.OPENAPI_GENERATE
    )
      return;
    this.queue = new Queue<RefreshJob>(MAINTENANCE, {
      connection: { ...this.redis.options, commandTimeout: undefined },
    });
    if (!this.env.WORKERS_ENABLED) return; // Producer-only API nodes still enqueue exact unlock deadlines.
    await this.queue.upsertJobScheduler(
      'enforcement-refresh',
      { every: ENFORCEMENT_REFRESH_MINUTES * 60_000 },
      {
        name: 'enforcement-refresh',
        data: {},
        opts: { removeOnComplete: true, removeOnFail: true },
      },
    );
  }
  async schedule(owner: string, due: number) {
    // Identical deadlines coalesce. Jobs carry only the owner ID; no site or policy data.
    try {
      await this.queue?.add(
        'enforcement-deadline',
        { owner },
        {
          jobId: `enf-${owner}-${due}`,
          delay: Math.max(0, due - +this.clock.now()),
          removeOnComplete: true,
          removeOnFail: true,
        },
      );
    } catch {
      this.logger.warn('Lease deadline queued for maintenance recovery');
    }
  }
  /** BR-ENF-10 / AC-ENF-10: verify Android acks after ENFORCEMENT_ACK_TIMEOUT_SECONDS (10 s). */
  async scheduleAckTimeout(owner: string, sessionId: string, version: number, delayMs: number) {
    try {
      await this.queue?.add(
        'enforcement-ack-timeout',
        { owner, sessionId, version },
        {
          jobId: `enf-ack-${owner}-${version}`,
          delay: Math.max(0, delayMs),
          removeOnComplete: true,
          removeOnFail: true,
        },
      );
    } catch {
      this.logger.warn('Android lockdown ack-timeout job could not be scheduled');
    }
  }
  async onApplicationShutdown() {
    await this.queue?.close();
  }
}
