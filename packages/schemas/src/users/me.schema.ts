import {
  GOAL_PERIODS,
  LOCALES,
  ONBOARDING_STEPS,
  THEMES,
  USER_CATEGORIES,
  USER_ROLES,
  USER_STATUSES,
  WEEKDAYS,
} from '@fokuslah/shared';
import { z } from 'zod';

export const LocaleSchema = z.enum(LOCALES);
export const ThemeSchema = z.enum(THEMES);
export const WeekdaySchema = z.enum(WEEKDAYS);
export const GoalPeriodSchema = z.enum(GOAL_PERIODS);

export const TimezoneSchema = z.string().refine(
  (value) => {
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: value });
      return true;
    } catch {
      return false;
    }
  },
  { message: 'Invalid IANA timezone' },
);

export const PreferencesSummarySchema = z.object({
  locale: LocaleSchema,
  theme: ThemeSchema,
  timezone: TimezoneSchema,
});

export const OnboardingProgressSchema = z.object({
  completed: z.boolean(),
  nextStep: z.enum(ONBOARDING_STEPS).nullable(),
});

/** `GET /users/me` (FR-USR-01): never includes hashes or internal fields. */
export const MeSchema = z.object({
  id: z.uuid(),
  email: z.email().max(254),
  displayName: z.string().min(2).max(50),
  role: z.enum(USER_ROLES),
  status: z.enum(USER_STATUSES),
  emailVerified: z.boolean(),
  userCategory: z.enum(USER_CATEGORIES).nullable(),
  onboardingCompleted: z.boolean(),
  onboarding: OnboardingProgressSchema,
  preferences: PreferencesSummarySchema,
});

export type Me = z.infer<typeof MeSchema>;

/** `PATCH /users/me` (FR-USR-02). */
export const UpdateMeSchema = z.object({
  displayName: z.string().min(2).max(50).optional(),
  userCategory: z.enum(USER_CATEGORIES).nullable().optional(),
});

export type UpdateMeInput = z.infer<typeof UpdateMeSchema>;
