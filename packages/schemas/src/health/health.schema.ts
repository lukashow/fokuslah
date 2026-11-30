import { z } from 'zod';

/** A public health probe never exposes infrastructure details. */
export const HealthSchema = z.object({ status: z.literal('ok') }).meta({ id: 'Health' });
export type Health = z.infer<typeof HealthSchema>;
