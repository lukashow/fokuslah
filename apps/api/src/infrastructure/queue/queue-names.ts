export const QUEUE_NAMES = ['email', 'push', 'ai', 'scheduling', 'maintenance', 'stats'] as const;
export type QueueName = (typeof QUEUE_NAMES)[number];
