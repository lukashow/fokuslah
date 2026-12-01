import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Job, Queue } from 'bullmq';
import { NOTIFICATION_EMAIL_BACKOFF_MS, NOTIFICATION_EMAIL_MAX_RETRIES } from '@fokuslah/shared';
import { API_ENV, type ApiEnv } from '../../config/env';
import { NotificationEmailService, type NotificationEmail } from './email.service';

export const EMAIL_QUEUE = 'email';
export const EMAIL_JOB = 'notification-email';

/**
 * NR-09: emails go through the `email` queue with retries so a slow SMTP server
 * never blocks the triggering request. Codegen and the e2e harness run without
 * workers (`WORKERS_ENABLED=false`), so there the send happens inline.
 */
@Injectable()
export class NotificationEmailQueue {
  private readonly logger = new Logger(NotificationEmailQueue.name);

  constructor(
    @InjectQueue(EMAIL_QUEUE) private readonly queue: Queue<NotificationEmail>,
    @Inject(API_ENV) private readonly env: ApiEnv,
    private readonly email: NotificationEmailService,
  ) {}

  async enqueue(payload: NotificationEmail): Promise<void> {
    try {
      if (!this.env.WORKERS_ENABLED) {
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
}

/** Executes queued email jobs; registered by QueueModule only when workers are enabled. */
@Processor(EMAIL_QUEUE)
export class NotificationEmailProcessor extends WorkerHost {
  constructor(private readonly email: NotificationEmailService) {
    super();
  }

  async process(job: Job<NotificationEmail>): Promise<void> {
    await this.email.send(job.data);
  }
}
