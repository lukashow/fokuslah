import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { Queue, Worker } from 'bullmq';
import type Redis from 'ioredis';
import { SCHEDULING_DEBOUNCE_SECONDS } from '@fokuslah/shared';
import { API_ENV, type ApiEnv } from '../../config/env';
import { REDIS } from '../../infrastructure/redis/redis.module';
import { CalendarSchedulingService } from './calendar-scheduling.service';

export const CALENDAR_SCHEDULE_QUEUE = 'scheduling';
export const CALENDAR_SCHEDULE_JOB = 'calendar-schedule';
export const CALENDAR_NEXT_WEEK_JOB = 'flexible-next-week';

type CalendarJob = { userId?: string };

/**
 * BR-CAL-06/07: per-user debounced placement plus the 15-minute pass that
 * creates next-week occurrences for users at 00:30 local. Workers are disabled
 * in tests and codegen; there placement runs inline so responses stay correct.
 */
@Injectable()
export class CalendarScheduleQueue implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(CalendarScheduleQueue.name);
  private queue?: Queue<CalendarJob>;
  private worker?: Worker<CalendarJob>;

  constructor(
    @Inject(API_ENV) private readonly env: ApiEnv,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly scheduling: CalendarSchedulingService,
  ) {}

  onApplicationBootstrap(): void {
    if (!this.env.WORKERS_ENABLED || this.env.OPENAPI_GENERATE) return;
    const connection = {
      ...this.redis.options,
      maxRetriesPerRequest: null,
      commandTimeout: undefined,
    };
    this.queue = new Queue<CalendarJob>(CALENDAR_SCHEDULE_QUEUE, { connection });
    this.worker = new Worker<CalendarJob>(
      CALENDAR_SCHEDULE_QUEUE,
      async (job) => {
        if (job.name === CALENDAR_NEXT_WEEK_JOB) {
          await this.scheduling.runForAllUsers();
          return;
        }
        if (job.data.userId) await this.scheduling.runForUser(job.data.userId);
      },
      { connection },
    );
    this.worker.on('failed', (job, error) => {
      this.logger.error(`Calendar job ${job?.id ?? 'unknown'} failed: ${String(error)}`);
    });
    void this.queue
      .upsertJobScheduler(
        CALENDAR_NEXT_WEEK_JOB,
        { pattern: '*/15 * * * *' },
        { name: CALENDAR_NEXT_WEEK_JOB, data: {} },
      )
      .catch((error) =>
        this.logger.error(`Calendar scheduler registration failed: ${String(error)}`),
      );
  }

  /** FR-CAL-05: debounce 60 s per user; inline when workers are off. */
  async schedule(userId: string): Promise<void> {
    if (!this.queue) {
      await this.scheduling.runForUser(userId);
      return;
    }
    // BullMQ v5 rejects custom ids containing `:`; keep the separator safe.
    const jobId = `${CALENDAR_SCHEDULE_JOB}-${userId}`;
    const existing = await this.queue.getJob(jobId);
    if (existing) await existing.remove().catch(() => undefined);
    await this.queue.add(
      CALENDAR_SCHEDULE_JOB,
      { userId },
      {
        jobId,
        delay: SCHEDULING_DEBOUNCE_SECONDS * 1000,
        removeOnComplete: true,
        removeOnFail: 1000,
      },
    );
  }

  async onApplicationShutdown(): Promise<void> {
    await this.worker?.close();
    await this.queue?.close();
  }
}
