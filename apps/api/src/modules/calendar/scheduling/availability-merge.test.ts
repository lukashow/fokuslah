import { describe, expect, it } from 'vitest';
import { mergeAvailabilityWindows, type AvailabilityMergeRule } from './availability-merge';

const base = {
  isPreferred: false,
  effectiveFrom: null,
  effectiveTo: null,
} satisfies Omit<AvailabilityMergeRule, 'weekday' | 'startTime' | 'endTime'>;

const window = (
  weekday: AvailabilityMergeRule['weekday'],
  startTime: string,
  endTime: string,
  patch: Partial<AvailabilityMergeRule> = {},
): AvailabilityMergeRule => ({ ...base, weekday, startTime, endTime, ...patch });

describe('mergeAvailabilityWindows', () => {
  it('joins contiguous same-day windows into one', () => {
    expect(
      mergeAvailabilityWindows([
        window('SATURDAY', '09:00', '12:00'),
        window('SATURDAY', '12:00', '17:00'),
        window('SATURDAY', '17:00', '21:00'),
      ]),
    ).toEqual([window('SATURDAY', '09:00', '21:00')]);
  });

  it('keeps gaps and different preference or effective ranges separate', () => {
    expect(
      mergeAvailabilityWindows([
        window('MONDAY', '08:00', '12:00'),
        window('MONDAY', '13:00', '18:00'),
        window('MONDAY', '18:00', '20:00', { isPreferred: true }),
        window('MONDAY', '20:00', '22:00', { effectiveFrom: '2027-01-01' }),
      ]),
    ).toEqual([
      window('MONDAY', '08:00', '12:00'),
      window('MONDAY', '13:00', '18:00'),
      window('MONDAY', '18:00', '20:00', { isPreferred: true }),
      window('MONDAY', '20:00', '22:00', { effectiveFrom: '2027-01-01' }),
    ]);
  });

  it('does not merge a cross-midnight window with the following day', () => {
    expect(
      mergeAvailabilityWindows([
        window('FRIDAY', '22:00', '02:00'),
        window('FRIDAY', '02:00', '05:00'),
      ]),
    ).toEqual([window('FRIDAY', '02:00', '05:00'), window('FRIDAY', '22:00', '02:00')]);
  });

  it('orders days from Monday and then by start time', () => {
    expect(
      mergeAvailabilityWindows([
        window('SUNDAY', '09:00', '10:00'),
        window('MONDAY', '14:00', '15:00'),
        window('MONDAY', '08:00', '09:00'),
      ]).map((item) => `${item.weekday}:${item.startTime}`),
    ).toEqual(['MONDAY:08:00', 'MONDAY:14:00', 'SUNDAY:09:00']);
  });
});
