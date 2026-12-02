import { getPeriodBounds } from './periods';
import type { HabitFrequency, HabitScheduleMode, Weekday } from '../enums';

export interface HabitStreakInput {
  frequency: HabitFrequency;
  timesPerWeek?: number | null;
  timesPerMonth?: number | null;
  /** Number of check-ins required for a DAILY day to count (BR-TLS-04). */
  dailyTarget?: number;
  /** Check-in local dates, `YYYY-MM-DD`, oldest or unordered. Duplicates count. */
  checkInDates: readonly string[];
  /** Today in the user's timezone. */
  today: string;
  weekStartsOn: Weekday;
}

export interface HabitStreak {
  currentStreak: number;
  longestStreak: number;
}

export interface HabitScheduleInput {
  frequency: HabitFrequency;
  scheduleMode: HabitScheduleMode;
  remindersEnabled: boolean;
  dailyTarget: number;
  reminderTimes?: readonly string[] | null;
  intervalMinutes?: number | null;
  activeFrom?: string | null;
  activeTo?: string | null;
}

export interface DueHabitContext {
  /** Check-ins already recorded for the current local date. */
  checkInsToday: number;
  /** Current local minute of day, 0–1439. */
  nowMinute: number;
  /** Current session phase start in local minutes, 0–1439. */
  phaseStartMinute: number;
  /** Current session phase end in local minutes; exceeds 1439 when the phase crosses midnight. */
  phaseEndMinute: number;
}

export interface ReminderContext {
  /** Minute of day to search from, 0–1439. */
  fromMinute: number;
  checkInsToday: number;
}

/** Shift a `YYYY-MM-DD` local date by whole days without time zones. */
export function addLocalDateDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/** Parse `HH:mm` into a minute of day; invalid values return `null`. */
export function parseHhMm(value: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function addMonths(month: string, months: number): string {
  const [year, value] = month.split('-').map(Number);
  return new Date(Date.UTC(year, value - 1 + months, 1)).toISOString().slice(0, 7);
}

/**
 * BR-TLS-04: DAILY = consecutive days with >= `dailyTarget` check-ins ending
 * today or yesterday; WEEKLY = consecutive weeks with >= timesPerWeek
 * check-ins; MONTHLY = consecutive months with >= timesPerMonth. The current
 * incomplete day/week/month never breaks the streak (it can extend it when
 * already met).
 */
export function computeHabitStreak(input: HabitStreakInput): HabitStreak {
  const dates = [...input.checkInDates].sort();
  if (input.frequency === 'DAILY') {
    return dailyStreak(dates, input.today, input.dailyTarget ?? 1);
  }

  const periods = new Map<string, number>();
  if (input.frequency === 'WEEKLY') {
    for (const date of dates) {
      const week = getPeriodBounds('WEEKLY', date, input.weekStartsOn).startDate;
      periods.set(week, (periods.get(week) ?? 0) + 1);
    }
    const target = input.timesPerWeek ?? 1;
    const current = getPeriodBounds('WEEKLY', input.today, input.weekStartsOn).startDate;
    return periodStreak(periods, target, current, (value) => addLocalDateDays(value, -7));
  }

  for (const date of dates) {
    const month = date.slice(0, 7);
    periods.set(month, (periods.get(month) ?? 0) + 1);
  }
  const target = input.timesPerMonth ?? 1;
  return periodStreak(periods, target, input.today.slice(0, 7), (value) => addMonths(value, -1));
}

/**
 * BR-TLS-11: only DAILY habits with reminders enabled and an unmet target are
 * due. TIME_OF_DAY habits are due when a reminder minute falls inside the
 * current phase; INTERVAL habits are due while inside their active window.
 */
export function isHabitDue(habit: HabitScheduleInput, context: DueHabitContext): boolean {
  if (
    habit.frequency !== 'DAILY' ||
    !habit.remindersEnabled ||
    context.checkInsToday >= habit.dailyTarget
  ) {
    return false;
  }

  if (habit.scheduleMode === 'INTERVAL') {
    const start = habit.activeFrom ? parseHhMm(habit.activeFrom) : null;
    const end = habit.activeTo ? parseHhMm(habit.activeTo) : null;
    if (start === null || end === null) return false;
    return context.nowMinute >= start && context.nowMinute < end;
  }

  const reminderMinutes = (habit.reminderTimes ?? [])
    .map(parseHhMm)
    .filter((value): value is number => value !== null);
  return reminderMinutes.some((minute) => {
    const shifted = minute < context.phaseStartMinute ? minute + 1440 : minute;
    return shifted >= context.phaseStartMinute && shifted < context.phaseEndMinute;
  });
}

/**
 * Next reminder minute on the current local day for the client-side reminder
 * engine (BR-TLS-09). Returns `null` when the habit is not due today or no
 * occurrence remains.
 */
export function nextHabitReminderMinute(
  habit: HabitScheduleInput,
  context: ReminderContext,
): number | null {
  if (
    habit.frequency !== 'DAILY' ||
    !habit.remindersEnabled ||
    context.checkInsToday >= habit.dailyTarget
  ) {
    return null;
  }

  if (habit.scheduleMode === 'INTERVAL') {
    const start = habit.activeFrom ? parseHhMm(habit.activeFrom) : null;
    const end = habit.activeTo ? parseHhMm(habit.activeTo) : null;
    const interval = habit.intervalMinutes;
    if (start === null || end === null || !interval || interval <= 0) return null;
    const from = Math.max(context.fromMinute, start);
    if (from > end) return null;
    const steps = Math.ceil((from - start) / interval);
    const next = start + steps * interval;
    return next < end ? next : null;
  }

  const reminderMinutes = (habit.reminderTimes ?? [])
    .map(parseHhMm)
    .filter((value): value is number => value !== null)
    .sort((a, b) => a - b);
  return reminderMinutes.find((minute) => minute >= context.fromMinute) ?? null;
}

function dailyStreak(dates: string[], today: string, target: number): HabitStreak {
  const counts = new Map<string, number>();
  for (const date of dates) counts.set(date, (counts.get(date) ?? 0) + 1);

  const met = (date: string) => (counts.get(date) ?? 0) >= target;
  let cursor = met(today) ? today : addLocalDateDays(today, -1);
  let current = 0;
  while (met(cursor)) {
    current += 1;
    cursor = addLocalDateDays(cursor, -1);
  }

  let longest = 0;
  let run = 0;
  let previous: string | undefined;
  for (const date of [...counts.keys()].sort()) {
    if (!met(date)) continue;
    run = previous && addLocalDateDays(previous, 1) === date ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = date;
  }
  return { currentStreak: current, longestStreak: Math.max(longest, current) };
}

function periodStreak(
  counts: Map<string, number>,
  target: number,
  currentPeriod: string,
  previous: (value: string) => string,
): HabitStreak {
  let current = 0;
  let cursor = currentPeriod;
  if ((counts.get(cursor) ?? 0) >= target) {
    current += 1;
    cursor = previous(cursor);
  } else {
    // The incomplete current period may be unmet without breaking the streak.
    cursor = previous(cursor);
  }
  while ((counts.get(cursor) ?? 0) >= target) {
    current += 1;
    cursor = previous(cursor);
  }

  const met = [...counts.entries()]
    .filter(([, count]) => count >= target)
    .map(([period]) => period)
    .sort();
  let longest = 0;
  let run = 0;
  let previousPeriod: string | undefined;
  for (const period of met) {
    run = previousPeriod && previous(previousPeriod) === period ? run + 1 : 1;
    longest = Math.max(longest, run);
    previousPeriod = period;
  }
  return { currentStreak: current, longestStreak: Math.max(longest, current) };
}
