import { GOAL_PERIODS, LOCALES, THEMES, WEEKDAYS } from '@fokuslah/shared';
import { z } from 'zod';

export const LocaleSchema = z.enum(LOCALES);
export const ThemeSchema = z.enum(THEMES);
export const WeekdaySchema = z.enum(WEEKDAYS);
export const GoalPeriodSchema = z.enum(GOAL_PERIODS);

const SUPPORTED_TIME_ZONES = new Set(Intl.supportedValuesOf('timeZone'));

/** FR-USR-04: a valid IANA zone from the platform list. */
export const TimezoneSchema = z
  .string()
  .max(64)
  .refine((value) => SUPPORTED_TIME_ZONES.has(value), { message: 'Invalid IANA timezone' });
