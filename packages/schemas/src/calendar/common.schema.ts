import { WEEKDAYS } from '@fokuslah/shared';
import { z } from 'zod';

/** A local calendar date `YYYY-MM-DD` (BR-GEN-03). */
export const CalendarLocalDateSchema = z.iso.date();
export type CalendarLocalDate = z.infer<typeof CalendarLocalDateSchema>;

/** A local wall time on the 15-minute scheduling grid (BR-CAL-01/04). */
export const CalendarLocalTimeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):(00|15|30|45)$/, 'Expected a 15-minute local time');

export const CalendarWeekdaySchema = z.enum(WEEKDAYS);

/** A palette token chosen by the client; the palette itself belongs to the UI. */
export const CalendarColorSchema = z
  .string()
  .trim()
  .regex(/^[a-z0-9][a-z0-9-]{0,31}$/, 'Expected a color token');

/** Shared `from`/`to` query, inclusive local dates (FR-CAL-02, FR-CAL-09). */
export const CalendarRangeQuerySchema = z
  .strictObject({
    from: CalendarLocalDateSchema,
    to: CalendarLocalDateSchema,
  })
  .refine((value) => value.from <= value.to, {
    message: 'from must not be after to',
    path: ['to'],
  });

export type CalendarRangeQuery = z.infer<typeof CalendarRangeQuerySchema>;

/** Effective dates are inclusive and ordered (BR-CAL-01). */
export function effectiveRangeOrdered(value: {
  effectiveFrom?: string | null;
  effectiveTo?: string | null;
}): boolean {
  return !value.effectiveFrom || !value.effectiveTo || value.effectiveFrom <= value.effectiveTo;
}
