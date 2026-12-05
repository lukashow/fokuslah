import { describe, expect, it } from 'vitest';
import { findAvailabilityOverlaps, type AvailabilityWindowLike } from './availability';

function window(
  weekday: AvailabilityWindowLike['weekday'],
  startTime: string,
  endTime: string,
): AvailabilityWindowLike {
  return { weekday, startTime, endTime };
}

describe('findAvailabilityOverlaps (FR-CAL-03)', () => {
  it('reports two overlapping windows on the same day', () => {
    const conflicts = findAvailabilityOverlaps([
      window('MONDAY', '09:00', '12:00'),
      window('MONDAY', '11:00', '13:00'),
    ]);
    expect(conflicts).toEqual([{ firstIndex: 0, secondIndex: 1 }]);
  });

  it('allows adjacent windows that only touch endpoints', () => {
    expect(
      findAvailabilityOverlaps([
        window('MONDAY', '09:00', '12:00'),
        window('MONDAY', '12:00', '14:00'),
      ]),
    ).toEqual([]);
  });

  it('allows the same window on different weekdays', () => {
    expect(
      findAvailabilityOverlaps([
        window('MONDAY', '09:00', '12:00'),
        window('TUESDAY', '09:00', '12:00'),
      ]),
    ).toEqual([]);
  });

  it('reports a cross-midnight window overlapping the next weekday', () => {
    const conflicts = findAvailabilityOverlaps([
      window('MONDAY', '22:00', '02:00'),
      window('TUESDAY', '01:00', '03:00'),
    ]);
    expect(conflicts).toEqual([{ firstIndex: 0, secondIndex: 1 }]);
  });

  it('allows a cross-midnight window that ends where the next one starts', () => {
    expect(
      findAvailabilityOverlaps([
        window('MONDAY', '22:00', '02:00'),
        window('TUESDAY', '02:00', '04:00'),
      ]),
    ).toEqual([]);
  });

  it('handles the Sunday → Monday week wrap', () => {
    const conflicts = findAvailabilityOverlaps([
      window('SUNDAY', '23:00', '01:00'),
      window('MONDAY', '00:30', '02:00'),
    ]);
    expect(conflicts).toEqual([{ firstIndex: 0, secondIndex: 1 }]);
  });

  it('treats an equal start and end as a full-day window', () => {
    const conflicts = findAvailabilityOverlaps([
      window('WEDNESDAY', '08:00', '08:00'),
      window('WEDNESDAY', '09:00', '10:00'),
    ]);
    expect(conflicts).toEqual([{ firstIndex: 0, secondIndex: 1 }]);
  });

  it('reports each conflicting pair once', () => {
    const conflicts = findAvailabilityOverlaps([
      window('MONDAY', '09:00', '12:00'),
      window('MONDAY', '10:00', '11:00'),
      window('MONDAY', '10:30', '11:30'),
    ]);
    expect(conflicts).toEqual([
      { firstIndex: 0, secondIndex: 1 },
      { firstIndex: 0, secondIndex: 2 },
      { firstIndex: 1, secondIndex: 2 },
    ]);
  });

  it('returns nothing for an empty or single window', () => {
    expect(findAvailabilityOverlaps([])).toEqual([]);
    expect(findAvailabilityOverlaps([window('FRIDAY', '08:00', '10:00')])).toEqual([]);
  });
});
