import {
  HYDRATION_AMOUNT_MAX_ML,
  HYDRATION_AMOUNT_MIN_ML,
  HYDRATION_DEFAULT_AMOUNT_ML,
} from '@fokuslah/shared';
import { z } from 'zod';
import { isoDateTime } from '../common/iso-datetime';

const LocalDate = z.iso.date();
const AmountMl = z.int().min(HYDRATION_AMOUNT_MIN_ML).max(HYDRATION_AMOUNT_MAX_ML);

export const HydrationLogSchema = z.object({
  id: z.uuid(),
  habitCheckInId: z.uuid().nullable(),
  loggedAt: isoDateTime(),
  localDate: LocalDate,
  amountMl: AmountMl,
});

export type HydrationLog = z.infer<typeof HydrationLogSchema>;

/** Manual "I drank water" entry; water-habit check-ins write their own log. */
export const CreateHydrationLogSchema = z.strictObject({
  amountMl: AmountMl.default(HYDRATION_DEFAULT_AMOUNT_ML),
});

export type CreateHydrationLogInput = z.infer<typeof CreateHydrationLogSchema>;

export const HydrationSummaryQuerySchema = z.strictObject({
  date: LocalDate.optional(),
});

export type HydrationSummaryQuery = z.infer<typeof HydrationSummaryQuerySchema>;

export const HydrationSummarySchema = z.object({
  totalMl: z.int().nonnegative(),
  count: z.int().nonnegative(),
});

export type HydrationSummary = z.infer<typeof HydrationSummarySchema>;
