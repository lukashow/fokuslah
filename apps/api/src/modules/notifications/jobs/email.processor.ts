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
  link: z.url().optional(),
});

export type EmailJob = z.infer<typeof EmailJobSchema>;

export interface EmailProcessorOptions {
  connection: Redis['options'];
  deliver: (job: EmailJob) => Promise<void>;
}

/** Creates the `email` worker; called only when workers are enabled (NR-09). */
export function createEmailWorker({
  connection,
  deliver,
}: EmailProcessorOptions): Worker<EmailJob> {
  return new Worker<EmailJob>(EMAIL_QUEUE, (job: Job<EmailJob>) => deliver(job.data), {
    connection: { ...connection, maxRetriesPerRequest: null, commandTimeout: undefined },
  });
}
