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
import type { QueueName } from '../../infrastructure/queue/queue-names';
import { REDIS } from '../../infrastructure/redis/redis.module';
import type { CriticalEmailType } from './email-templates';
import { NotificationEmailService } from './email.service';
import { NotificationsRepository } from './notifications.repository';

export const EMAIL_QUEUE: QueueName = 'email';
export const EMAIL_JOB = 'notification-email';

/**
 * Job data carries no recipient address and no rendered content: the worker
 * resolves the address from the user id. The one-time link is needed to render
 * the mail and is never retained — jobs are removed on completion and failure.
 */
export interface EmailJob {
  userId: string;
  type: CriticalEmailType;
  link?: string;
}

/**
 * NR-09: emails go through a BullMQ queue with retries so a slow SMTP server
 * never blocks the triggering request. The queue and worker exist only when
 * workers are enabled (not during codegen or the e2e harness); without them the
 * send happens inline so development and tests still get their mail.
 */
@Injectable()
export class NotificationEmailQueue implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(NotificationEmailQueue.name);
  private queue?: Queue<EmailJob>;
  private worker?: Worker<EmailJob>;

  constructor(
    @Inject(API_ENV) private readonly env: ApiEnv,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly email: NotificationEmailService,
    private readonly repository: NotificationsRepository,
  ) {}

  onApplicationBootstrap(): void {
    if (!this.env.WORKERS_ENABLED || this.env.OPENAPI_GENERATE) return;
    this.queue = this.createQueue();
    this.worker = this.createWorker();
  }

  async enqueue(job: EmailJob): Promise<void> {
    try {
      if (!this.queue) {
        await this.deliver(job);
        return;
      }
      await this.queue.add(EMAIL_JOB, job, {
        attempts: NOTIFICATION_EMAIL_MAX_RETRIES + 1,
        backoff: { type: 'exponential', delay: NOTIFICATION_EMAIL_BACKOFF_MS },
        // No retained payload after the outcome is known.
        removeOnComplete: true,
        removeOnFail: true,
      });
    } catch (error) {
      // NR-09: a delivery failure is logged, never surfaced to the caller.
      this.logger.error(`Notification email could not be queued: ${String(error)}`);
    }
  }

  /** Resolves recipient and locale at send time; nothing was stored in the job. */
  async deliver(job: EmailJob): Promise<void> {
    const recipient = await this.repository.findRecipient(job.userId);
    if (!recipient) {
      this.logger.warn(`Notification email dropped: no recipient for user ${job.userId}`);
      return;
    }
    await this.email.send({
      to: recipient.email,
      locale: recipient.locale,
      type: job.type,
      link: job.link,
    });
  }

  async onApplicationShutdown(): Promise<void> {
    await this.worker?.close();
    await this.queue?.close();
  }

  /** One connection per queue and worker; never logs the Redis URL. */
  private connection() {
    return { ...this.redis.options, maxRetriesPerRequest: null, commandTimeout: undefined };
  }

  protected createQueue(): Queue<EmailJob> {
    return new Queue<EmailJob>(EMAIL_QUEUE, { connection: this.connection() });
  }

  protected createWorker(): Worker<EmailJob> {
    return new Worker<EmailJob>(EMAIL_QUEUE, (job: Job<EmailJob>) => this.deliver(job.data), {
      connection: this.connection(),
    });
  }
}
