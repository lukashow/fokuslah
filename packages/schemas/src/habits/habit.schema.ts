import {
  HABIT_DAILY_TARGET_MAX,
  HABIT_DAILY_TARGET_MIN,
  HABIT_FREQUENCIES,
  HABIT_ICON_NAMES,
  HABIT_INTERVAL_MINUTES_MAX,
  HABIT_INTERVAL_MINUTES_MIN,
  HABIT_REMINDER_TIMES_MAX,
  HABIT_SCHEDULE_MODES,
  HABIT_TIMES_PER_MONTH_MAX,
  HABIT_TIMES_PER_MONTH_MIN,
  HABIT_TIMES_PER_WEEK_MAX,
  HABIT_TIMES_PER_WEEK_MIN,
  HYDRATION_AMOUNT_MAX_ML,
  HYDRATION_AMOUNT_MIN_ML,
} from '@fokuslah/shared';
import { z } from 'zod';
import { isoDateTime } from '../common/iso-datetime';

const LocalDate = z.iso.date();
const HhMm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:mm');

export const HabitSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1).max(60),
  description: z.string().max(500),
  icon: z.enum(HABIT_ICON_NAMES),
  frequency: z.enum(HABIT_FREQUENCIES),
  timesPerWeek: z.int().nullable(),
  timesPerMonth: z.int().nullable(),
  scheduleMode: z.enum(HABIT_SCHEDULE_MODES),
  reminderTimes: z.array(HhMm),
  intervalMinutes: z.int().nullable(),
  activeFrom: HhMm.nullable(),
  activeTo: HhMm.nullable(),
  dailyTarget: z.int(),
  remindersEnabled: z.boolean(),
  hydrationAmountMl: z.int().nullable(),
  archivedAt: isoDateTime().nullable(),
  createdAt: isoDateTime(),
});

export type Habit = z.infer<typeof HabitSchema>;

export const CreateHabitSchema = z
  .strictObject({
    name: z.string().trim().min(1).max(60),
    description: z.string().trim().max(500).optional(),
    icon: z.enum(HABIT_ICON_NAMES),
    frequency: z.enum(HABIT_FREQUENCIES),
    timesPerWeek: z.int().min(HABIT_TIMES_PER_WEEK_MIN).max(HABIT_TIMES_PER_WEEK_MAX).optional(),
    timesPerMonth: z.int().min(HABIT_TIMES_PER_MONTH_MIN).max(HABIT_TIMES_PER_MONTH_MAX).optional(),
    scheduleMode: z.enum(HABIT_SCHEDULE_MODES).default('TIME_OF_DAY'),
    reminderTimes: z.array(HhMm).max(HABIT_REMINDER_TIMES_MAX).default([]),
    intervalMinutes: z
      .int()
      .min(HABIT_INTERVAL_MINUTES_MIN)
      .max(HABIT_INTERVAL_MINUTES_MAX)
      .nullable()
      .optional(),
    activeFrom: HhMm.nullable().optional(),
    activeTo: HhMm.nullable().optional(),
    dailyTarget: z.int().min(HABIT_DAILY_TARGET_MIN).max(HABIT_DAILY_TARGET_MAX).default(1),
    remindersEnabled: z.boolean().default(true),
    hydrationAmountMl: z
      .int()
      .min(HYDRATION_AMOUNT_MIN_ML)
      .max(HYDRATION_AMOUNT_MAX_ML)
      .nullable()
      .optional(),
  })
  .superRefine((habit, ctx) => {
    if (habit.frequency === 'DAILY') {
      if (habit.timesPerWeek !== undefined)
        ctx.addIssue({
          code: 'custom',
          path: ['timesPerWeek'],
          message: 'DAILY has no timesPerWeek',
        });
      if (habit.timesPerMonth !== undefined)
        ctx.addIssue({
          code: 'custom',
          path: ['timesPerMonth'],
          message: 'DAILY has no timesPerMonth',
        });
    }
    if (habit.frequency === 'WEEKLY') {
      if (habit.timesPerWeek === undefined)
        ctx.addIssue({
          code: 'custom',
          path: ['timesPerWeek'],
          message: 'WEEKLY needs timesPerWeek',
        });
      if (habit.timesPerMonth !== undefined)
        ctx.addIssue({
          code: 'custom',
          path: ['timesPerMonth'],
          message: 'WEEKLY has no timesPerMonth',
        });
    }
    if (habit.frequency === 'MONTHLY') {
      if (habit.timesPerMonth === undefined)
        ctx.addIssue({
          code: 'custom',
          path: ['timesPerMonth'],
          message: 'MONTHLY needs timesPerMonth',
        });
      if (habit.timesPerWeek !== undefined)
        ctx.addIssue({
          code: 'custom',
          path: ['timesPerWeek'],
          message: 'MONTHLY has no timesPerWeek',
        });
    }
    if (habit.hydrationAmountMl != null && habit.frequency !== 'DAILY') {
      ctx.addIssue({
        code: 'custom',
        path: ['hydrationAmountMl'],
        message: 'Only DAILY habits can write hydration logs',
      });
    }
    if (habit.frequency !== 'DAILY') {
      if (habit.remindersEnabled)
        ctx.addIssue({
          code: 'custom',
          path: ['remindersEnabled'],
          message: 'WEEKLY and MONTHLY habits cannot remind',
        });
      if (habit.reminderTimes.length > 0)
        ctx.addIssue({
          code: 'custom',
          path: ['reminderTimes'],
          message: 'WEEKLY and MONTHLY habits have no timed reminders',
        });
      if (habit.scheduleMode !== 'TIME_OF_DAY')
        ctx.addIssue({
          code: 'custom',
          path: ['scheduleMode'],
          message: 'WEEKLY and MONTHLY habits use TIME_OF_DAY only',
        });
    }
    if (habit.scheduleMode === 'INTERVAL') {
      if (habit.frequency !== 'DAILY')
        ctx.addIssue({ code: 'custom', path: ['frequency'], message: 'INTERVAL requires DAILY' });
      if (habit.intervalMinutes == null)
        ctx.addIssue({
          code: 'custom',
          path: ['intervalMinutes'],
          message: 'INTERVAL needs intervalMinutes',
        });
      if (habit.activeFrom == null || habit.activeTo == null)
        ctx.addIssue({
          code: 'custom',
          path: ['activeFrom'],
          message: 'INTERVAL needs an active window',
        });
      else if (habit.activeFrom >= habit.activeTo)
        ctx.addIssue({
          code: 'custom',
          path: ['activeTo'],
          message: 'activeTo must be after activeFrom',
        });
      if (habit.reminderTimes.length > 0)
        ctx.addIssue({
          code: 'custom',
          path: ['reminderTimes'],
          message: 'INTERVAL has no fixed reminder times',
        });
    } else {
      if (habit.intervalMinutes != null)
        ctx.addIssue({
          code: 'custom',
          path: ['intervalMinutes'],
          message: 'TIME_OF_DAY has no interval',
        });
      if (habit.activeFrom != null || habit.activeTo != null)
        ctx.addIssue({
          code: 'custom',
          path: ['activeFrom'],
          message: 'TIME_OF_DAY has no active window',
        });
      if (habit.remindersEnabled && habit.reminderTimes.length === 0)
        ctx.addIssue({
          code: 'custom',
          path: ['reminderTimes'],
          message: 'Add at least one reminder time',
        });
    }
  });

export type CreateHabitInput = z.infer<typeof CreateHabitSchema>;

export const UpdateHabitSchema = z
  .strictObject({
    name: z.string().trim().min(1).max(60).optional(),
    description: z.string().trim().max(500).optional(),
    icon: z.enum(HABIT_ICON_NAMES).optional(),
    frequency: z.enum(HABIT_FREQUENCIES).optional(),
    timesPerWeek: z
      .int()
      .min(HABIT_TIMES_PER_WEEK_MIN)
      .max(HABIT_TIMES_PER_WEEK_MAX)
      .nullable()
      .optional(),
    timesPerMonth: z
      .int()
      .min(HABIT_TIMES_PER_MONTH_MIN)
      .max(HABIT_TIMES_PER_MONTH_MAX)
      .nullable()
      .optional(),
    scheduleMode: z.enum(HABIT_SCHEDULE_MODES).optional(),
    reminderTimes: z.array(HhMm).max(HABIT_REMINDER_TIMES_MAX).optional(),
    intervalMinutes: z
      .int()
      .min(HABIT_INTERVAL_MINUTES_MIN)
      .max(HABIT_INTERVAL_MINUTES_MAX)
      .nullable()
      .optional(),
    activeFrom: HhMm.nullable().optional(),
    activeTo: HhMm.nullable().optional(),
    dailyTarget: z.int().min(HABIT_DAILY_TARGET_MIN).max(HABIT_DAILY_TARGET_MAX).optional(),
    remindersEnabled: z.boolean().optional(),
    hydrationAmountMl: z
      .int()
      .min(HYDRATION_AMOUNT_MIN_ML)
      .max(HYDRATION_AMOUNT_MAX_ML)
      .nullable()
      .optional(),
    archived: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'At least one field is required' })
  .superRefine((value, ctx) => {
    if (
      value.frequency !== undefined &&
      value.frequency !== 'DAILY' &&
      value.hydrationAmountMl != null
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['hydrationAmountMl'],
        message: 'Only DAILY habits can write hydration logs',
      });
    }
  });

export type UpdateHabitInput = z.infer<typeof UpdateHabitSchema>;

/** `POST /habits/plan`: AI proposes a small set of habits for a target. */
export const HabitPlanRequestSchema = z.strictObject({
  target: z.string().trim().min(3).max(300),
});

export const HabitPlanItemSchema = z.object({
  name: z.string().trim().min(1).max(60),
  description: z.string().trim().max(500).default(''),
  icon: z.string().trim().max(40).default('target'),
  frequency: z.enum(HABIT_FREQUENCIES),
  dailyTarget: z.int().min(HABIT_DAILY_TARGET_MIN).max(HABIT_DAILY_TARGET_MAX).default(1),
  timesPerWeek: z
    .int()
    .min(HABIT_TIMES_PER_WEEK_MIN)
    .max(HABIT_TIMES_PER_WEEK_MAX)
    .nullable()
    .default(null),
  timesPerMonth: z
    .int()
    .min(HABIT_TIMES_PER_MONTH_MIN)
    .max(HABIT_TIMES_PER_MONTH_MAX)
    .nullable()
    .default(null),
  reminderTimes: z.array(HhMm).max(HABIT_REMINDER_TIMES_MAX).default([]),
  remindersEnabled: z.boolean().default(true),
});

export const HabitPlanSchema = z.object({
  habits: z.array(HabitPlanItemSchema).min(1).max(8),
});

export type HabitPlanRequest = z.infer<typeof HabitPlanRequestSchema>;
export type HabitPlanItem = z.infer<typeof HabitPlanItemSchema>;
export type HabitPlan = z.infer<typeof HabitPlanSchema>;

export const HabitListQuerySchema = z.strictObject({
  includeArchived: z.enum(['true', 'false']).optional(),
});

export type HabitListQuery = z.infer<typeof HabitListQuerySchema>;

export const HabitCheckInSchema = z.object({
  id: z.uuid(),
  habitId: z.uuid(),
  localDate: LocalDate,
  sequence: z.int().positive(),
  loggedAt: isoDateTime(),
  clientRequestId: z.string().max(100).nullable(),
});

export type HabitCheckIn = z.infer<typeof HabitCheckInSchema>;

export const CreateHabitCheckInSchema = z.strictObject({
  localDate: LocalDate.optional(),
  clientRequestId: z.string().trim().min(1).max(100).optional(),
});

export type CreateHabitCheckInInput = z.infer<typeof CreateHabitCheckInSchema>;

export const HabitCheckInQuerySchema = z.strictObject({
  from: LocalDate,
  to: LocalDate,
});

export type HabitCheckInQuery = z.infer<typeof HabitCheckInQuerySchema>;

export const HabitWithStatsSchema = HabitSchema.extend({
  currentStreak: z.int().nonnegative(),
  longestStreak: z.int().nonnegative(),
  today: z.object({
    localDate: LocalDate,
    count: z.int().nonnegative(),
    target: z.int().positive(),
    met: z.boolean(),
  }),
  recentCheckIns: z.array(
    z.object({
      localDate: LocalDate,
      count: z.int().positive(),
    }),
  ),
});

export type HabitWithStats = z.infer<typeof HabitWithStatsSchema>;
