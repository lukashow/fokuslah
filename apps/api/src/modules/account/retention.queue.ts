import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
  type OnModuleInit,
} from '@nestjs/common';
import { Queue, Worker } from 'bullmq';
import type Redis from 'ioredis';
import { API_ENV, type ApiEnv } from '../../config/env';
import { Clock } from '../../common/clock/clock';
import { REDIS } from '../../infrastructure/redis/redis.module';
import { RetentionService } from './retention.service';

const MAINTENANCE_QUEUE = 'maintenance';
const RETENTION_JOB = 'retention-daily';

@Injectable()
export class RetentionQueue implements OnModuleInit, OnApplicationBootstrap, OnApplicationShutdown {
  private queue?: Queue;
  private worker?: Worker;
  private readonly logger = new Logger(RetentionQueue.name);

  constructor(
    @Inject(API_ENV) private readonly env: ApiEnv,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly retention: RetentionService,
    private readonly clock: Clock,
  ) {}

  async onModuleInit() {
    if (this.env.OPENAPI_GENERATE) return;
    this.queue = new Queue(MAINTENANCE_QUEUE, {
      connection: { ...this.redis.options, commandTimeout: undefined },
    });
    if (!this.env.WORKERS_ENABLED) return;
    await this.queue.upsertJobScheduler(
      RETENTION_JOB,
      { every: 24 * 60 * 60 * 1000 },
      {
        name: RETENTION_JOB,
        data: {},
        opts: { removeOnComplete: true, removeOnFail: true },
      },
    );
  }

  onApplicationBootstrap() {
    if (!this.env.WORKERS_ENABLED || this.env.OPENAPI_GENERATE) return;
    this.worker = new Worker(
      MAINTENANCE_QUEUE,
      async (job) => {
        if (job.name === RETENTION_JOB) await this.retention.run(this.clock.now());
      },
      {
        connection: {
          ...this.redis.options,
          maxRetriesPerRequest: null,
          commandTimeout: undefined,
        },
      },
    );
    this.worker.on('error', () => this.logger.warn('Retention worker unavailable'));
  }

  async onApplicationShutdown() {
    await this.worker?.close();
    await this.queue?.close();
  }
}
