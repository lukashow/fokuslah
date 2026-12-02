import { describe, expect, it } from 'vitest';
import {
  computeHabitStreak,
  isHabitDue,
  nextHabitReminderMinute,
  type HabitScheduleInput,
} from './habits';

const weekStartsOn = 'MONDAY' as const;

describe('BR-TLS-04 habit streaks', () => {
  it('AC-TLS-04: daily streak counts today and the two previous days', () => {
    expect(
      computeHabitStreak({
        frequency: 'DAILY',
        checkInDates: ['2026-03-02', '2026-03-03', '2026-03-04'],
        today: '2026-03-04',
        weekStartsOn,
      }),
    ).toEqual({ currentStreak: 3, longestStreak: 3 });
    expect(
      computeHabitStreak({
        frequency: 'DAILY',
        checkInDates: ['2026-03-02', '2026-03-04'],
        today: '2026-03-04',
        weekStartsOn,
      }),
    ).toEqual({ currentStreak: 1, longestStreak: 1 });
  });

  it('AC-TLS-05: weekly streak counts completed weeks and ignores the open one', () => {
    expect(
      computeHabitStreak({
        frequency: 'WEEKLY',
        timesPerWeek: 3,
        checkInDates: [
          '2026-02-17',
          '2026-02-18',
          '2026-02-19',
          '2026-02-24',
          '2026-02-25',
          '2026-02-26',
          '2026-03-02',
        ],
        today: '2026-03-04',
        weekStartsOn,
      }),
    ).toEqual({ currentStreak: 2, longestStreak: 2 });
  });

  it('AC-TLS-10: monthly streak counts completed months and ignores the open one', () => {
    expect(
      computeHabitStreak({
        frequency: 'MONTHLY',
        timesPerMonth: 4,
        checkInDates: [
          '2026-01-01',
          '2026-01-02',
          '2026-01-03',
          '2026-01-04',
          '2026-02-01',
          '2026-02-02',
          '2026-02-03',
          '2026-02-04',
          '2026-03-01',
        ],
        today: '2026-03-04',
        weekStartsOn,
      }),
    ).toEqual({ currentStreak: 2, longestStreak: 2 });
  });

  it('a met current week extends the streak', () => {
    expect(
      computeHabitStreak({
        frequency: 'WEEKLY',
        timesPerWeek: 2,
        checkInDates: ['2026-02-23', '2026-02-24', '2026-03-02', '2026-03-03'],
        today: '2026-03-04',
        weekStartsOn,
      }).currentStreak,
    ).toBe(2);
  });

  it('BR-TLS-04/10: DAILY counts occurrences against dailyTarget', () => {
    expect(
      computeHabitStreak({
        frequency: 'DAILY',
        dailyTarget: 2,
        checkInDates: ['2026-03-02', '2026-03-02', '2026-03-03', '2026-03-03', '2026-03-04'],
        today: '2026-03-04',
        weekStartsOn,
      }),
    ).toEqual({ currentStreak: 2, longestStreak: 2 });
  });
});

const baseHabit: HabitScheduleInput = {
  frequency: 'DAILY',
  scheduleMode: 'TIME_OF_DAY',
  remindersEnabled: true,
  dailyTarget: 1,
  reminderTimes: ['07:00'],
};

describe('BR-TLS-09/11 habit reminders and due habits', () => {
  it('AC-TLS-11: fixed reminder times fire twice; WEEKLY never fires', () => {
    const fixed = { ...baseHabit, reminderTimes: ['07:00', '19:00'] };
    expect(nextHabitReminderMinute(fixed, { fromMinute: 0, checkInsToday: 0 })).toBe(7 * 60);
    expect(nextHabitReminderMinute(fixed, { fromMinute: 8 * 60, checkInsToday: 0 })).toBe(19 * 60);
    expect(
      nextHabitReminderMinute(
        { ...fixed, frequency: 'WEEKLY' },
        { fromMinute: 0, checkInsToday: 0 },
      ),
    ).toBeNull();
  });

  it('AC-TLS-12: INTERVAL reminders stop at the target and the window end', () => {
    const water = {
      ...baseHabit,
      scheduleMode: 'INTERVAL' as const,
      intervalMinutes: 30,
      activeFrom: '09:00',
      activeTo: '22:00',
      dailyTarget: 3,
    };
    expect(nextHabitReminderMinute(water, { fromMinute: 9 * 60, checkInsToday: 0 })).toBe(9 * 60);
    expect(nextHabitReminderMinute(water, { fromMinute: 9 * 60 + 1, checkInsToday: 0 })).toBe(
      9 * 60 + 30,
    );
    expect(nextHabitReminderMinute(water, { fromMinute: 9 * 60, checkInsToday: 3 })).toBeNull();
    expect(nextHabitReminderMinute(water, { fromMinute: 22 * 60, checkInsToday: 0 })).toBeNull();
  });

  it('AC-TLS-15: a 07:00 habit is hidden in a 14:00 phase; the interval window is shown', () => {
    const workout = baseHabit;
    const water: HabitScheduleInput = {
      ...baseHabit,
      scheduleMode: 'INTERVAL',
      intervalMinutes: 45,
      activeFrom: '09:00',
      activeTo: '22:00',
    };
    const phase = {
      checkInsToday: 0,
      nowMinute: 14 * 60,
      phaseStartMinute: 14 * 60,
      phaseEndMinute: 15 * 60,
    };
    expect(isHabitDue(workout, phase)).toBe(false);
    expect(isHabitDue(water, phase)).toBe(true);
  });

  it('a met habit is no longer due', () => {
    expect(
      isHabitDue(baseHabit, {
        checkInsToday: 1,
        nowMinute: 7 * 60,
        phaseStartMinute: 7 * 60,
        phaseEndMinute: 8 * 60,
      }),
    ).toBe(false);
  });
});
