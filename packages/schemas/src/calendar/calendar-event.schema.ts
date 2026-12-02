import { z } from 'zod';
import { isoDateTime } from '../common/iso-datetime';
import { CalendarColorSchema } from './common.schema';

const instant = () => z.iso.datetime({ offset: true });

const eventFields = {
  title: z.string().trim().min(1).max(120),
  description: z.string().max(2000).nullable().optional(),
  startsAt: instant(),
  endsAt: instant().nullable().optional(),
  allDay: z.boolean().default(false),
  isCountdown: z.boolean().default(false),
  /** Defaults to true for timed events and false for all-day events. */
  isBusy: z.boolean().optional(),
  color: CalendarColorSchema,
};

/** A one-off calendar event (domain-model §5.2). */
export const CalendarEventSchema = z.object({
  id: z.uuid(),
  title: z.string().min(1).max(120),
  description: z.string().max(2000).nullable(),
  startsAt: isoDateTime(),
  endsAt: isoDateTime().nullable(),
  allDay: z.boolean(),
  isCountdown: z.boolean(),
  isBusy: z.boolean(),
  color: CalendarColorSchema,
  createdAt: isoDateTime(),
  updatedAt: isoDateTime(),
});

export type CalendarEvent = z.infer<typeof CalendarEventSchema>;

function endsAfterStart(value: { startsAt?: string; endsAt?: string | null }): boolean {
  return !value.startsAt || !value.endsAt || new Date(value.endsAt) >= new Date(value.startsAt);
}

export const CreateCalendarEventSchema = z
  .strictObject(eventFields)
  .refine(endsAfterStart, { message: 'endsAt must not be before startsAt', path: ['endsAt'] });

export type CreateCalendarEventInput = z.infer<typeof CreateCalendarEventSchema>;

export const UpdateCalendarEventSchema = z
  .strictObject({
    title: z.string().trim().min(1).max(120).optional(),
    description: z.string().max(2000).nullable().optional(),
    startsAt: instant().optional(),
    endsAt: instant().nullable().optional(),
    allDay: z.boolean().optional(),
    isCountdown: z.boolean().optional(),
    isBusy: z.boolean().optional(),
    color: CalendarColorSchema.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'At least one field is required' })
  .refine(endsAfterStart, { message: 'endsAt must not be before startsAt', path: ['endsAt'] });

export type UpdateCalendarEventInput = z.infer<typeof UpdateCalendarEventSchema>;

export const CalendarEventListSchema = z.array(CalendarEventSchema);

/** `GET /calendar/countdowns` (FR-CAL-02, BR-TLS-07): at most three items. */
export const CountdownItemSchema = z.object({
  eventId: z.uuid(),
  title: z.string().max(120),
  startsAt: isoDateTime(),
});

export type CountdownItem = z.infer<typeof CountdownItemSchema>;

export const CountdownListSchema = z.array(CountdownItemSchema).max(3);
