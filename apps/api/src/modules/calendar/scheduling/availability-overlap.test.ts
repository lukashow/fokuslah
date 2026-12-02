import { describe, expect, it } from 'vitest';
import { findAvailabilityOverlaps } from './availability-overlap';
import type { AvailabilityRule } from './types';

function window(overrides: Partial<AvailabilityRule>): AvailabilityRule {
  return {
    weekday: 'MONDAY',
    startTime: '09:00',
    endTime: '12:00',
    isPreferred: false,
    ...overrides,
  };
}

describe('FR-CAL-03 availability overlap detection', () => {
  it('AC-CAL-03: two overlapping Monday windows conflict', () => {
    const overlaps = findAvailabilityOverlaps([
      window({ startTime: '09:00', endTime: '12:00' }),
      window({ startTime: '11:00', endTime: '13:00' }),
    ]);
    expect(overlaps).toHaveLength(1);
    expect(overlaps[0]).toMatchObject({
      firstIndex: 0,
      secondIndex: 1,
      startsOn: 'MONDAY',
      startsAt: '11:00',
      endsAt: '12:00',
    });
  });

  it('accepts adjacent windows', () => {
    expect(
      findAvailabilityOverlaps([
        window({ startTime: '09:00', endTime: '12:00' }),
        window({ startTime: '12:00', endTime: '13:00' }),
      ]),
    ).toEqual([]);
  });

  it('detects a cross-midnight window running into the next weekday', () => {
    const overlaps = findAvailabilityOverlaps([
      window({ weekday: 'SUNDAY', startTime: '23:00', endTime: '01:30' }),
      window({ weekday: 'MONDAY', startTime: '01:00', endTime: '02:00' }),
    ]);
    expect(overlaps).toHaveLength(1);
    expect(overlaps[0].startsOn).toBe('MONDAY');
    expect(overlaps[0].startsAt).toBe('01:00');
    expect(overlaps[0].endsAt).toBe('01:30');
  });

  it('does not confuse a cross-midnight window with the following week', () => {
    expect(
      findAvailabilityOverlaps([
        window({ weekday: 'SATURDAY', startTime: '23:00', endTime: '01:00' }),
        window({ weekday: 'MONDAY', startTime: '00:30', endTime: '01:30' }),
      ]),
    ).toEqual([]);
  });

  it('allows the same weekday in disjoint effective ranges', () => {
    expect(
      findAvailabilityOverlaps([
        window({ effectiveFrom: '2026-01-01', effectiveTo: '2026-02-28' }),
        window({ effectiveFrom: '2026-03-01', effectiveTo: '2026-06-30' }),
      ]),
    ).toEqual([]);
  });

  it('still reports the same weekday when the effective ranges overlap', () => {
    expect(
      findAvailabilityOverlaps([
        window({ effectiveFrom: '2026-01-01', effectiveTo: '2026-03-31' }),
        window({ effectiveFrom: '2026-03-01', effectiveTo: '2026-06-30' }),
      ]),
    ).toHaveLength(1);
  });

  it('compares a bounded window with an unbounded one inside its range', () => {
    expect(
      findAvailabilityOverlaps([
        window({ effectiveFrom: '2026-01-01', effectiveTo: '2026-02-28' }),
        window({ effectiveFrom: '2026-04-01' }),
      ]),
    ).toEqual([]);
    expect(
      findAvailabilityOverlaps([
        window({ effectiveFrom: '2026-01-01', effectiveTo: '2026-03-31' }),
        window({ effectiveFrom: '2026-03-01' }),
      ]),
    ).toHaveLength(1);
  });

  it('ignores a night window whose effective range ends well before the other', () => {
    expect(
      findAvailabilityOverlaps([
        window({
          weekday: 'SUNDAY',
          startTime: '23:00',
          endTime: '01:30',
          effectiveFrom: '2026-01-01',
          effectiveTo: '2026-02-28',
        }),
        window({
          weekday: 'MONDAY',
          startTime: '01:00',
          endTime: '02:00',
          effectiveFrom: '2026-03-01',
          effectiveTo: '2026-03-31',
        }),
      ]),
    ).toEqual([]);
  });

  it('detects a night spill when the effective ranges are adjacent', () => {
    // 2026-03-01 is a Sunday; its 23:00-01:30 window spills into the Monday
    // where the second window starts applying.
    expect(
      findAvailabilityOverlaps([
        window({
          weekday: 'SUNDAY',
          startTime: '23:00',
          endTime: '01:30',
          effectiveFrom: '2026-01-01',
          effectiveTo: '2026-03-01',
        }),
        window({
          weekday: 'MONDAY',
          startTime: '01:00',
          endTime: '02:00',
          effectiveFrom: '2026-03-02',
          effectiveTo: '2026-03-31',
        }),
      ]),
    ).toHaveLength(1);
  });

  it('treats a full-day window as overlapping the next day', () => {
    const overlaps = findAvailabilityOverlaps([
      window({ weekday: 'SUNDAY', startTime: '00:00', endTime: '00:00' }),
      window({ weekday: 'MONDAY', startTime: '08:00', endTime: '09:00' }),
    ]);
    // A 24-hour Sunday window ends exactly at Monday 00:00, so 08:00 is free.
    expect(overlaps).toEqual([]);
    expect(
      findAvailabilityOverlaps([
        window({ weekday: 'SUNDAY', startTime: '20:00', endTime: '02:00' }),
        window({ weekday: 'MONDAY', startTime: '01:00', endTime: '03:00' }),
      ]),
    ).toHaveLength(1);
  });
});
