import { describe, expect, it } from 'vitest';
import {
  dateRangeToWall,
  hourLabel,
  kindLabelKey,
  segmentBadges,
  segmentClass,
  segmentToDateRange,
  type CalendarSegment,
} from './localizer';

describe('segmentToDateRange / dateRangeToWall', () => {
  it('round-trips a wall-time segment through RBC dates', () => {
    const segment = { date: '2026-12-02', startMinutes: 14 * 60, endMinutes: 15 * 60 };
    const { start, end } = segmentToDateRange(segment);
    expect(dateRangeToWall(start)).toEqual({ date: '2026-12-02', minutes: 840 });
    expect(dateRangeToWall(end)).toEqual({ date: '2026-12-02', minutes: 900 });
  });

  it('keeps wall times across midnight-split segments', () => {
    const { start, end } = segmentToDateRange({ date: '2026-12-02', startMinutes: 0, endMinutes: 1440 });
    expect(dateRangeToWall(start)).toEqual({ date: '2026-12-02', minutes: 0 });
    // 24:00 is the next day's midnight — same wall instant.
    expect(dateRangeToWall(end)).toEqual({ date: '2026-12-03', minutes: 0 });
  });
});

describe('hourLabel', () => {
  it('formats hours with the 24-hour cycle', () => {
    expect(hourLabel(new Date(2026, 11, 2, 9, 0))).toBe('09:00');
    expect(hourLabel(new Date(2026, 11, 2, 23, 0))).toBe('23:00');
  });
});

describe('segmentClass', () => {
  it('distinguishes preferred availability', () => {
    expect(segmentClass('availability', true)).toBe('rbc-event-week-availability-preferred');
    expect(segmentClass('availability', false)).toBe('rbc-event-week-availability');
    expect(segmentClass('taskBlock')).toBe('rbc-event-week-taskBlock');
  });
});

describe('segmentBadges', () => {
  it('reports the badge flags from a segment', () => {
    const flags = segmentBadges({
      placedBy: 'AUTO',
      hasConflict: true,
      outsideAvailability: false,
      warning: 'slot taken',
    } satisfies Partial<CalendarSegment>);
    expect(flags).toEqual({ auto: true, conflict: true, outside: false, unplaced: true });
  });
});

describe('kindLabelKey', () => {
  it('maps every kind to its legend key', () => {
    for (const kind of ['availability', 'fixed', 'event', 'flexible', 'taskBlock'] as const) {
      expect(kindLabelKey(kind)).toBe(kind);
    }
  });
});
