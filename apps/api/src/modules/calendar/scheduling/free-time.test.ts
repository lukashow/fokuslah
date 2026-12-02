import { describe, expect, it } from 'vitest';
import { expandAvailabilityWindows, expandFixedBlocks } from './expand';
import { computeFreeTime, isOutsideFreeTime } from './free-time';
import { localTimeOf, resolveLocalInstant } from './time';

const BERLIN = 'Europe/Berlin';
const KUALA_LUMPUR = 'Asia/Kuala_Lumpur';
const range = { from: '2026-03-02', to: '2026-03-02', timeZone: BERLIN };
const beforeTheWeek = resolveLocalInstant('2026-03-01', '00:00', BERLIN);

describe('BR-CAL-03 free focus time', () => {
  it('AC-CAL-04: with no windows a free day is 08:00-22:00', () => {
    const availability = expandAvailabilityWindows([], range);
    const free = computeFreeTime({ availability, busy: [], ...range, now: beforeTheWeek });
    expect(free.totalMinutes).toBe(14 * 60);
    expect(free.freeMinutesByDay).toEqual({ '2026-03-02': 840 });
    expect(localTimeOf(free.intervals[0].startsAt, BERLIN)).toBe('08:00');
    expect(localTimeOf(free.intervals[0].endsAt, BERLIN)).toBe('22:00');
  });

  it('AC-CAL-01: sleep removes 23:30-07:00 from free time', () => {
    const sleep = expandFixedBlocks(
      [
        {
          weekdays: ['MONDAY', 'TUESDAY'],
          startTime: '23:30',
          endTime: '07:00',
        },
      ],
      { from: '2026-03-02', to: '2026-03-03', timeZone: BERLIN },
    );
    const availability = expandAvailabilityWindows(
      [
        { weekday: 'MONDAY', startTime: '00:00', endTime: '00:00', isPreferred: false },
        { weekday: 'TUESDAY', startTime: '00:00', endTime: '00:00', isPreferred: false },
      ],
      { from: '2026-03-02', to: '2026-03-03', timeZone: BERLIN },
    );
    const free = computeFreeTime({
      availability,
      busy: sleep,
      from: '2026-03-02',
      to: '2026-03-03',
      timeZone: BERLIN,
      now: beforeTheWeek,
    });
    expect(free.freeMinutesByDay['2026-03-02']).toBe(23.5 * 60);
    expect(free.freeMinutesByDay['2026-03-03']).toBe(16.5 * 60);
    const monday = free.intervals.find((item) => item.startsAt < sleep[0].startsAt);
    expect(monday).toBeDefined();
    expect(localTimeOf(monday?.endsAt ?? new Date(0), BERLIN)).toBe('23:30');
    const tuesday = free.intervals.find((item) => localTimeOf(item.startsAt, BERLIN) === '07:00');
    expect(tuesday).toBeDefined();
    expect(localTimeOf(tuesday?.endsAt ?? new Date(0), BERLIN)).toBe('23:30');
  });

  it('keeps the Sunday spill in a Monday-start week (AC-CAL-01 regression)', () => {
    const week = { from: '2026-03-02', to: '2026-03-08', timeZone: BERLIN };
    const availability = expandAvailabilityWindows(
      [
        { weekday: 'MONDAY', startTime: '00:00', endTime: '00:00', isPreferred: false },
        { weekday: 'TUESDAY', startTime: '00:00', endTime: '00:00', isPreferred: false },
        { weekday: 'WEDNESDAY', startTime: '00:00', endTime: '00:00', isPreferred: false },
        { weekday: 'THURSDAY', startTime: '00:00', endTime: '00:00', isPreferred: false },
        { weekday: 'FRIDAY', startTime: '00:00', endTime: '00:00', isPreferred: false },
        { weekday: 'SATURDAY', startTime: '00:00', endTime: '00:00', isPreferred: false },
        { weekday: 'SUNDAY', startTime: '00:00', endTime: '00:00', isPreferred: false },
      ],
      week,
    );
    const sleep = expandFixedBlocks(
      [
        {
          weekdays: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'],
          startTime: '23:30',
          endTime: '07:00',
        },
      ],
      week,
    );
    const free = computeFreeTime({ availability, busy: sleep, ...week, now: beforeTheWeek });
    expect(free.freeMinutesByDay).toEqual({
      '2026-03-02': 990,
      '2026-03-03': 990,
      '2026-03-04': 990,
      '2026-03-05': 990,
      '2026-03-06': 990,
      '2026-03-07': 990,
      '2026-03-08': 990,
    });
    expect(localTimeOf(free.intervals[0].startsAt, BERLIN)).toBe('07:00');
  });

  it('drops the past and keeps the remainder of today', () => {
    const availability = expandAvailabilityWindows([], range);
    const now = resolveLocalInstant('2026-03-02', '15:00', BERLIN);
    const free = computeFreeTime({ availability, busy: [], ...range, now });
    expect(free.intervals).toHaveLength(1);
    expect(localTimeOf(free.intervals[0].startsAt, BERLIN)).toBe('15:00');
    expect(free.totalMinutes).toBe(7 * 60);
  });

  it('subtracts a busy event from a custom window', () => {
    const availability = expandAvailabilityWindows(
      [
        {
          weekday: 'MONDAY',
          startTime: '09:00',
          endTime: '12:00',
          isPreferred: true,
        },
      ],
      range,
    );
    const free = computeFreeTime({
      availability,
      busy: [
        {
          startsAt: resolveLocalInstant('2026-03-02', '10:00', BERLIN),
          endsAt: resolveLocalInstant('2026-03-02', '10:30', BERLIN),
        },
      ],
      ...range,
      now: beforeTheWeek,
    });
    expect(free.totalMinutes).toBe(150);
    expect(free.intervals.map((item) => localTimeOf(item.startsAt, BERLIN))).toEqual([
      '09:00',
      '10:30',
    ]);
  });

  it('accounts for the 23-hour spring DST day', () => {
    const availability = expandAvailabilityWindows(
      [{ weekday: 'SUNDAY', startTime: '00:00', endTime: '00:00', isPreferred: false }],
      { from: '2026-03-29', to: '2026-03-29', timeZone: BERLIN },
    );
    const free = computeFreeTime({
      availability,
      busy: [],
      from: '2026-03-29',
      to: '2026-03-29',
      timeZone: BERLIN,
      now: resolveLocalInstant('2026-03-28', '00:00', BERLIN),
    });
    expect(free.totalMinutes).toBe(23 * 60);
    expect(free.intervals[0].endsAt.getTime() - free.intervals[0].startsAt.getTime()).toBe(
      23 * 60 * 60 * 1000,
    );
  });

  it('accounts for the 25-hour autumn DST day', () => {
    const availability = expandAvailabilityWindows(
      [{ weekday: 'SUNDAY', startTime: '00:00', endTime: '00:00', isPreferred: false }],
      { from: '2026-10-25', to: '2026-10-25', timeZone: BERLIN },
    );
    const free = computeFreeTime({
      availability,
      busy: [],
      from: '2026-10-25',
      to: '2026-10-25',
      timeZone: BERLIN,
      now: resolveLocalInstant('2026-10-24', '00:00', BERLIN),
    });
    expect(free.totalMinutes).toBe(25 * 60);
    expect(free.intervals[0].endsAt.getTime() - free.intervals[0].startsAt.getTime()).toBe(
      25 * 60 * 60 * 1000,
    );
  });

  it('splits a cross-midnight free range across both local days', () => {
    const availability = expandAvailabilityWindows(
      [
        {
          weekday: 'MONDAY',
          startTime: '22:00',
          endTime: '02:00',
          isPreferred: false,
        },
      ],
      { from: '2026-03-02', to: '2026-03-02', timeZone: BERLIN },
    );
    const free = computeFreeTime({
      availability,
      busy: [],
      from: '2026-03-02',
      to: '2026-03-03',
      timeZone: BERLIN,
      now: beforeTheWeek,
    });
    expect(free.freeMinutesByDay).toEqual({ '2026-03-02': 120, '2026-03-03': 120 });
  });

  it('flags a task block outside free time', () => {
    const availability = expandAvailabilityWindows([], range);
    const free = computeFreeTime({ availability, busy: [], ...range, now: beforeTheWeek });
    const inside = {
      startsAt: resolveLocalInstant('2026-03-02', '09:00', BERLIN),
      endsAt: resolveLocalInstant('2026-03-02', '10:00', BERLIN),
    };
    const outside = {
      startsAt: resolveLocalInstant('2026-03-02', '23:00', BERLIN),
      endsAt: resolveLocalInstant('2026-03-02', '23:30', BERLIN),
    };
    expect(isOutsideFreeTime(inside, free.intervals)).toBe(false);
    expect(isOutsideFreeTime(outside, free.intervals)).toBe(true);
  });

  it('ignores the system timezone', () => {
    const availability = expandAvailabilityWindows([], {
      from: '2026-03-02',
      to: '2026-03-02',
      timeZone: KUALA_LUMPUR,
    });
    const free = computeFreeTime({
      availability,
      busy: [],
      from: '2026-03-02',
      to: '2026-03-02',
      timeZone: KUALA_LUMPUR,
      now: resolveLocalInstant('2026-03-01', '00:00', KUALA_LUMPUR),
    });
    expect(free.totalMinutes).toBe(840);
  });
});
