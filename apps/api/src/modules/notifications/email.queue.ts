import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { Queue } from 'bullmq';
import type Redis from 'ioredis';
import type { Worker } from 'bullmq';
import { NOTIFICATION_EMAIL_BACKOFF_MS, NOTIFICATION_EMAIL_MAX_RETRIES } from '@fokuslah/shared';
import { API_ENV, type ApiEnv } from '../../config/env';
import { REDIS } from '../../infrastructure/redis/redis.module';
import { NotificationEmailService } from './email.service';
import { EMAIL_JOB, EMAIL_QUEUE } from './jobs/email.constants';
import { createEmailWorker, type EmailJob } from './jobs/email.processor';
import { NotificationsRepository } from './notifications.repository';

export { EMAIL_JOB, EMAIL_QUEUE } from './jobs/email.constants';
export type { EmailJob } from './jobs/email.processor';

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

  /** True when the mail was dispatched (queued) or sent inline. */
  async enqueue(job: EmailJob): Promise<boolean> {
    try {
      if (!this.queue) return await this.deliver(job);
      await this.queue.add(EMAIL_JOB, job, {
        attempts: NOTIFICATION_EMAIL_MAX_RETRIES + 1,
        backoff: { type: 'exponential', delay: NOTIFICATION_EMAIL_BACKOFF_MS },
        // No retained payload after the outcome is known.
        removeOnComplete: true,
        removeOnFail: true,
      });
      return true;
    } catch (error) {
      // NR-09: a delivery failure is logged, never surfaced to the caller.
      this.logger.error(`Notification email could not be queued: ${String(error)}`);
      return false;
    }
  }

  /** Resolves recipient and locale at send time; nothing was stored in the job. */
  async deliver(job: EmailJob): Promise<boolean> {
    const recipient = await this.repository.findRecipient(job.userId);
    if (!recipient) {
      this.logger.warn(`Notification email dropped: no recipient for user ${job.userId}`);
      return false;
    }
    await this.email.send({
      to: recipient.email,
      locale: recipient.locale,
      type: job.type,
      link: job.link,
    });
    return true;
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
    return createEmailWorker({
      connection: this.redis.options,
      deliver: (job) => this.deliver(job),
    });
  }
}
