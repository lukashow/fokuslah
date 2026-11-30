import { z } from 'zod';

/** Persist interpolation values, never rendered templates or delivery bodies. */
export const NotificationParamsSchema = z.record(z.string(), z.union([z.string(), z.number()]));
export type NotificationParams = z.infer<typeof NotificationParamsSchema>;
