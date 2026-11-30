import { z } from 'zod';

/** Normalized email (FR-AUTH-02): trimmed, lower-cased, max 254. */
export const EmailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254));

export type Email = z.infer<typeof EmailSchema>;
