import { describe, expect, it } from 'vitest';
import { CreateHabitSchema, UpdateHabitSchema } from './habit.schema';

const base = {
  name: 'Read',
  icon: 'target' as const,
  frequency: 'DAILY' as const,
  reminderTimes: ['07:00'],
};

describe('habit schemas', () => {
  it('accepts a fixed-time daily habit', () => {
    expect(CreateHabitSchema.safeParse(base).success).toBe(true);
  });

  it('requires timesPerWeek for a WEEKLY habit and no timed reminders', () => {
    expect(CreateHabitSchema.safeParse({ ...base, frequency: 'WEEKLY' }).success).toBe(false);
    expect(
      CreateHabitSchema.safeParse({
        ...base,
        frequency: 'WEEKLY',
        timesPerWeek: 3,
        remindersEnabled: false,
        reminderTimes: [],
      }).success,
    ).toBe(true);
  });

  it('rejects an interval window that ends before it starts', () => {
    expect(
      CreateHabitSchema.safeParse({
        ...base,
        scheduleMode: 'INTERVAL',
        reminderTimes: [],
        intervalMinutes: 30,
        activeFrom: '22:00',
        activeTo: '09:00',
      }).success,
    ).toBe(false);
  });

  it('requires timesPerMonth for MONTHLY and bounds the daily target', () => {
    expect(CreateHabitSchema.safeParse({ ...base, frequency: 'MONTHLY' }).success).toBe(false);
    expect(
      CreateHabitSchema.safeParse({
        ...base,
        frequency: 'MONTHLY',
        timesPerMonth: 4,
        remindersEnabled: false,
        reminderTimes: [],
      }).success,
    ).toBe(true);
    expect(
      CreateHabitSchema.safeParse({
        ...base,
        scheduleMode: 'INTERVAL',
        reminderTimes: [],
        intervalMinutes: 30,
        activeFrom: '09:00',
        activeTo: '22:00',
        dailyTarget: 31,
      }).success,
    ).toBe(false);
  });

  it('only allows hydration amounts on daily habits', () => {
    expect(CreateHabitSchema.safeParse({ ...base, hydrationAmountMl: 250 }).success).toBe(true);
    expect(
      CreateHabitSchema.safeParse({
        ...base,
        frequency: 'WEEKLY',
        timesPerWeek: 3,
        remindersEnabled: false,
        reminderTimes: [],
        hydrationAmountMl: 250,
      }).success,
    ).toBe(false);
    expect(
      UpdateHabitSchema.safeParse({
        frequency: 'WEEKLY',
        timesPerWeek: 3,
        hydrationAmountMl: 250,
      }).success,
    ).toBe(false);
  });

  it('rejects reminders on a weekly habit and an empty update', () => {
    expect(
      CreateHabitSchema.safeParse({
        ...base,
        frequency: 'WEEKLY',
        timesPerWeek: 3,
        remindersEnabled: true,
        reminderTimes: ['07:00'],
      }).success,
    ).toBe(false);
    expect(UpdateHabitSchema.safeParse({}).success).toBe(false);
  });
});
