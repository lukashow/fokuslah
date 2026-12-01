import { Worker, type Job } from 'bullmq';
import type Redis from 'ioredis';
import { CRITICAL_EMAIL_TYPES } from '../email-templates';
import { z } from 'zod';
import { EMAIL_QUEUE } from './email.constants';

/** Internal job contract (standards/backend.md §5): ids only, never recipient or rendered copy. */
export const EmailJobSchema = z.object({
  userId: z.uuid(),
  type: z.enum(CRITICAL_EMAIL_TYPES),
  /** One-time link needed to render the mail; jobs are not retained after completion. */
  link: z.url(),
});

export type EmailJob = z.infer<typeof EmailJobSchema>;

export interface EmailProcessorOptions {
  connection: Redis['options'];
  deliver: (job: EmailJob) => Promise<boolean>;
}

/** Creates the `email` worker; called only when workers are enabled (NR-09). */
export function createEmailWorker({
  connection,
  deliver,
}: EmailProcessorOptions): Worker<EmailJob> {
  return new Worker<EmailJob>(
    EMAIL_QUEUE,
    async (job: Job<unknown>) => {
      const parsed = EmailJobSchema.safeParse(job.data);
      if (!parsed.success) {
        // A malformed (or legacy) job must not reach the recipient lookup.
        console.warn(`Dropping invalid ${EMAIL_QUEUE} job ${job.id ?? 'unknown'}`);
        return;
      }
      await deliver(parsed.data);
    },
    {
      connection: { ...connection, maxRetriesPerRequest: null, commandTimeout: undefined },
    },
  );
}
