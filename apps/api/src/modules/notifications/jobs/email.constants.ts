import type { QueueName } from '../../../infrastructure/queue/queue-names';

/** Queue name comes from the shared catalog, never a local literal (architecture/api.md §7). */
export const EMAIL_QUEUE: QueueName = 'email';
export const EMAIL_JOB = 'notification-email';
