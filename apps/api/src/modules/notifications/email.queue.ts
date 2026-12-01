import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { Queue, Worker, type Job } from 'bullmq';
import type Redis from 'ioredis';
import { NOTIFICATION_EMAIL_BACKOFF_MS, NOTIFICATION_EMAIL_MAX_RETRIES } from '@fokuslah/shared';
import { API_ENV, type ApiEnv } from '../../config/env';
import { REDIS } from '../../infrastructure/redis/redis.module';
import { NotificationEmailService, type NotificationEmail } from './email.service';

export const EMAIL_QUEUE = 'email';
export const EMAIL_JOB = 'notification-email';

/**
 * NR-09: emails go through a BullMQ queue with retries so a slow SMTP server
 * never blocks the triggering request. The queue and worker exist only when
 * workers are enabled (not during codegen or the e2e harness); without them the
 * send happens inline so development and tests still get their mail.
 */
@Injectable()
export class NotificationEmailQueue implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(NotificationEmailQueue.name);
  private queue?: Queue<NotificationEmail>;
  private worker?: Worker<NotificationEmail>;

  constructor(
    @Inject(API_ENV) private readonly env: ApiEnv,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly email: NotificationEmailService,
  ) {}

  onApplicationBootstrap(): void {
    if (!this.env.WORKERS_ENABLED || this.env.OPENAPI_GENERATE) return;
    this.queue = this.createQueue();
    this.worker = this.createWorker();
  }

  async enqueue(payload: NotificationEmail): Promise<void> {
    try {
      if (!this.queue) {
        await this.email.send(payload);
        return;
      }
      await this.queue.add(EMAIL_JOB, payload, {
        attempts: NOTIFICATION_EMAIL_MAX_RETRIES + 1,
        backoff: { type: 'exponential', delay: NOTIFICATION_EMAIL_BACKOFF_MS },
        removeOnComplete: 1000,
        removeOnFail: 1000,
      });
    } catch (error) {
      // NR-09: a delivery failure is logged, never surfaced to the caller.
      this.logger.error(`Notification email could not be queued: ${String(error)}`);
    }
  }

  async onApplicationShutdown(): Promise<void> {
    await this.worker?.close();
    await this.queue?.close();
  }

  /** One connection per queue and worker; never logs the Redis URL. */
  private connection() {
    return { ...this.redis.options, maxRetriesPerRequest: null, commandTimeout: undefined };
  }

  protected createQueue(): Queue<NotificationEmail> {
    return new Queue<NotificationEmail>(EMAIL_QUEUE, { connection: this.connection() });
  }

  protected createWorker(): Worker<NotificationEmail> {
    return new Worker<NotificationEmail>(
      EMAIL_QUEUE,
      (job: Job<NotificationEmail>) => this.email.send(job.data),
      { connection: this.connection() },
    );
  }
}
