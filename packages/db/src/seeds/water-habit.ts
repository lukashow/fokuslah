import {
  HABIT_ACTIVE_WINDOW_DEFAULT,
  HYDRATION_DEFAULT_AMOUNT_ML,
  HYDRATION_WATER_DAILY_TARGET,
  HYDRATION_WATER_INTERVAL_MINUTES,
  type HabitIconName,
} from '@fokuslah/shared';
import type { habits } from '../schema/tools';

// The seeded name is intentionally locale-independent (users can rename the
// habit); the migration backfill uses the same literal.
export const WATER_HABIT_NAME = 'Drink water';
export const WATER_HABIT_ICON: HabitIconName = 'droplet';

/**
 * FR-TLS-22: every user owns one active water habit whose check-ins also write
 * a HydrationLog. Columns match the migration backfill in 0009.
 */
export function waterHabitValues(): Omit<typeof habits.$inferInsert, 'userId'> {
  return {
    name: WATER_HABIT_NAME,
    icon: WATER_HABIT_ICON,
    frequency: 'DAILY',
    scheduleMode: 'INTERVAL',
    reminderTimes: [],
    intervalMinutes: HYDRATION_WATER_INTERVAL_MINUTES,
    activeFrom: HABIT_ACTIVE_WINDOW_DEFAULT.activeFrom,
    activeTo: HABIT_ACTIVE_WINDOW_DEFAULT.activeTo,
    dailyTarget: HYDRATION_WATER_DAILY_TARGET,
    remindersEnabled: true,
    hydrationAmountMl: HYDRATION_DEFAULT_AMOUNT_ML,
  };
}
