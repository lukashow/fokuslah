import { describe, expect, it } from 'vitest';
import { expandAvailabilityWindows } from './expand';
import { autoPlaceFlexibleOccurrences, planningWeekStarts } from './placement';
import { localDateOf, localTimeOf, localTimeToMinutes, resolveLocalInstant } from './time';
import type { AvailabilityOccurrence, FlexibleBlockRule, FlexiblePlacementState } from './types';

const BERLIN = 'Europe/Berlin';
const WEEK = '2026-03-30'; // Monday
const beforeWeek = resolveLocalInstant('2026-03-29', '12:00', BERLIN);

function block(overrides: Partial<FlexibleBlockRule> = {}): FlexibleBlockRule {
  return {
    id: 'gym',
    durationMinutes: 120,
    timesPerWeek: 3,
    allowedWeekdays: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'],
    windowStart: '18:00',
    windowEnd: '23:00',
    isActive: true,
    ...overrides,
  };
}

function availabilityFor(from: string, to: string): AvailabilityOccurrence[] {
  return expandAvailabilityWindows([], { from, to, timeZone: BERLIN });
}

describe('BR-CAL-06 flexible auto-placement', () => {
  it('AC-CAL-05: places 3 occurrences on 3 days at the latest start', () => {
    const { plans } = autoPlaceFlexibleOccurrences({
      blocks: [block()],
      weekStarts: [WEEK],
      placements: [],
      busy: [],
      availability: availabilityFor(WEEK, '2026-04-05'),
      now: beforeWeek,
      timeZone: BERLIN,
    });
    expect(plans).toHaveLength(3);
    expect(plans.every((plan) => plan.startsAt && plan.endsAt)).toBe(true);
    expect(plans.map((plan) => localDateOf(plan.startsAt as Date, BERLIN))).toEqual([
      '2026-03-30',
      '2026-03-31',
      '2026-04-01',
    ]);
    expect(
      plans.map((plan) => [
        localTimeOf(plan.startsAt as Date, BERLIN),
        localTimeOf(plan.endsAt as Date, BERLIN),
      ]),
    ).toEqual([
      ['21:00', '23:00'],
      ['21:00', '23:00'],
      ['21:00', '23:00'],
    ]);
    expect(plans.map((plan) => (plan.startsAt ? 'AUTO' : 'UNPLACED'))).toEqual([
      'AUTO',
      'AUTO',
      'AUTO',
    ]);
  });

  it('prefers a non-preferred slot over a preferred one', () => {
    const availability = [
      ...expandAvailabilityWindows(
        [{ weekday: 'MONDAY', startTime: '19:00', endTime: '20:00', isPreferred: true }],
        { from: WEEK, to: WEEK, timeZone: BERLIN },
      ),
      ...expandAvailabilityWindows(
        [{ weekday: 'MONDAY', startTime: '18:00', endTime: '19:00', isPreferred: false }],
        { from: WEEK, to: WEEK, timeZone: BERLIN },
      ),
    ];
    const {
      plans: [plan],
    } = autoPlaceFlexibleOccurrences({
      blocks: [
        block({ timesPerWeek: 1, windowStart: '18:00', windowEnd: '20:00', durationMinutes: 60 }),
      ],
      weekStarts: [WEEK],
      placements: [],
      busy: [],
      availability,
      now: beforeWeek,
      timeZone: BERLIN,
    });
    expect(localTimeOf(plan.startsAt as Date, BERLIN)).toBe('18:00');
  });

  it('treats a partially covered preferred slot as preferred', () => {
    const availability = expandAvailabilityWindows(
      [{ weekday: 'MONDAY', startTime: '18:30', endTime: '20:00', isPreferred: true }],
      { from: WEEK, to: WEEK, timeZone: BERLIN },
    );
    const {
      plans: [plan],
    } = autoPlaceFlexibleOccurrences({
      blocks: [
        block({ timesPerWeek: 1, windowStart: '18:00', windowEnd: '20:00', durationMinutes: 60 }),
      ],
      weekStarts: [WEEK],
      placements: [],
      busy: [],
      availability,
      now: beforeWeek,
      timeZone: BERLIN,
    });
    expect(localTimeOf(plan.startsAt as Date, BERLIN)).toBe('19:00');
  });

  it('treats a partially covered non-preferred slot as non-preferred', () => {
    const availability = expandAvailabilityWindows(
      [{ weekday: 'MONDAY', startTime: '18:00', endTime: '19:30', isPreferred: false }],
      { from: WEEK, to: WEEK, timeZone: BERLIN },
    );
    const {
      plans: [plan],
    } = autoPlaceFlexibleOccurrences({
      blocks: [
        block({ timesPerWeek: 1, windowStart: '18:00', windowEnd: '20:00', durationMinutes: 60 }),
      ],
      weekStarts: [WEEK],
      placements: [],
      busy: [],
      availability,
      now: beforeWeek,
      timeZone: BERLIN,
    });
    expect(localTimeOf(plan.startsAt as Date, BERLIN)).toBe('19:00');
  });

  it('allows a partially covered preferred slot when it is the only option', () => {
    const availability = expandAvailabilityWindows(
      [{ weekday: 'MONDAY', startTime: '18:30', endTime: '20:00', isPreferred: true }],
      { from: WEEK, to: WEEK, timeZone: BERLIN },
    );
    const {
      plans: [plan],
    } = autoPlaceFlexibleOccurrences({
      blocks: [
        block({ timesPerWeek: 1, windowStart: '18:00', windowEnd: '19:00', durationMinutes: 60 }),
      ],
      weekStarts: [WEEK],
      placements: [],
      busy: [],
      availability,
      now: beforeWeek,
      timeZone: BERLIN,
    });
    expect(localTimeOf(plan.startsAt as Date, BERLIN)).toBe('18:00');
  });

  it('prefers a slot fully outside availability over any availability slot', () => {
    const availability = expandAvailabilityWindows(
      [{ weekday: 'MONDAY', startTime: '18:00', endTime: '21:00', isPreferred: true }],
      { from: WEEK, to: WEEK, timeZone: BERLIN },
    );
    const {
      plans: [plan],
    } = autoPlaceFlexibleOccurrences({
      blocks: [block({ timesPerWeek: 1, durationMinutes: 60 })],
      weekStarts: [WEEK],
      placements: [],
      busy: [],
      availability,
      now: beforeWeek,
      timeZone: BERLIN,
    });
    expect(localTimeOf(plan.startsAt as Date, BERLIN)).toBe('22:00');
  });

  it('skips a fully blocked day and tries the next one', () => {
    const { plans } = autoPlaceFlexibleOccurrences({
      blocks: [block({ timesPerWeek: 1 })],
      weekStarts: [WEEK],
      placements: [],
      busy: [
        {
          startsAt: resolveLocalInstant(WEEK, '18:00', BERLIN),
          endsAt: resolveLocalInstant(WEEK, '23:00', BERLIN),
        },
      ],
      availability: availabilityFor(WEEK, '2026-04-05'),
      now: beforeWeek,
      timeZone: BERLIN,
    });
    expect(localDateOf(plans[0].startsAt as Date, BERLIN)).toBe('2026-03-31');
  });

  it('never moves a USER placement and plans around it', () => {
    const userPlacement: FlexiblePlacementState = {
      flexibleBlockId: 'gym',
      weekStart: WEEK,
      occurrence: 1,
      startsAt: resolveLocalInstant(WEEK, '18:00', BERLIN),
      endsAt: resolveLocalInstant(WEEK, '20:00', BERLIN),
      placedBy: 'USER',
    };
    const { plans } = autoPlaceFlexibleOccurrences({
      blocks: [block()],
      weekStarts: [WEEK],
      placements: [userPlacement],
      busy: [],
      availability: availabilityFor(WEEK, '2026-04-05'),
      now: beforeWeek,
      timeZone: BERLIN,
    });
    expect(plans).toHaveLength(2);
    expect(plans.map((plan) => localDateOf(plan.startsAt as Date, BERLIN))).toEqual([
      '2026-03-31',
      '2026-04-01',
    ]);
  });

  it('reports a conflicting USER placement without moving it', () => {
    const userPlacement: FlexiblePlacementState = {
      flexibleBlockId: 'gym',
      weekStart: WEEK,
      occurrence: 1,
      startsAt: resolveLocalInstant(WEEK, '18:00', BERLIN),
      endsAt: resolveLocalInstant(WEEK, '20:00', BERLIN),
      placedBy: 'USER',
    };
    const { plans, conflictedUserPlacements } = autoPlaceFlexibleOccurrences({
      blocks: [block()],
      weekStarts: [WEEK],
      placements: [userPlacement],
      busy: [
        {
          startsAt: resolveLocalInstant(WEEK, '19:00', BERLIN),
          endsAt: resolveLocalInstant(WEEK, '19:30', BERLIN),
        },
      ],
      availability: availabilityFor(WEEK, '2026-04-05'),
      now: beforeWeek,
      timeZone: BERLIN,
    });
    expect(conflictedUserPlacements).toEqual([userPlacement]);
    expect(plans.map((plan) => localDateOf(plan.startsAt as Date, BERLIN))).toEqual([
      '2026-03-31',
      '2026-04-01',
    ]);
  });

  it('does not flag a USER placement that matches nothing', () => {
    const userPlacement: FlexiblePlacementState = {
      flexibleBlockId: 'gym',
      weekStart: WEEK,
      occurrence: 1,
      startsAt: resolveLocalInstant(WEEK, '18:00', BERLIN),
      endsAt: resolveLocalInstant(WEEK, '20:00', BERLIN),
      placedBy: 'USER',
    };
    const { conflictedUserPlacements } = autoPlaceFlexibleOccurrences({
      blocks: [block({ timesPerWeek: 1 })],
      weekStarts: [WEEK],
      placements: [userPlacement],
      busy: [],
      availability: availabilityFor(WEEK, '2026-04-05'),
      now: beforeWeek,
      timeZone: BERLIN,
    });
    expect(conflictedUserPlacements).toEqual([]);
  });

  it('flags two overlapping USER placements without moving either', () => {
    const first: FlexiblePlacementState = {
      flexibleBlockId: 'gym',
      weekStart: WEEK,
      occurrence: 1,
      startsAt: resolveLocalInstant(WEEK, '18:00', BERLIN),
      endsAt: resolveLocalInstant(WEEK, '20:00', BERLIN),
      placedBy: 'USER',
    };
    const second: FlexiblePlacementState = {
      flexibleBlockId: 'gym',
      weekStart: WEEK,
      occurrence: 2,
      startsAt: resolveLocalInstant(WEEK, '19:00', BERLIN),
      endsAt: resolveLocalInstant(WEEK, '21:00', BERLIN),
      placedBy: 'USER',
    };
    const { plans, conflictedUserPlacements } = autoPlaceFlexibleOccurrences({
      blocks: [block({ timesPerWeek: 2 })],
      weekStarts: [WEEK],
      placements: [first, second],
      busy: [],
      availability: availabilityFor(WEEK, '2026-04-05'),
      now: beforeWeek,
      timeZone: BERLIN,
    });
    expect(plans).toEqual([]);
    expect(conflictedUserPlacements).toEqual([first, second]);
  });

  it('re-places a conflicting AUTO placement', () => {
    const autoPlacement: FlexiblePlacementState = {
      flexibleBlockId: 'gym',
      weekStart: WEEK,
      occurrence: 1,
      startsAt: resolveLocalInstant(WEEK, '18:00', BERLIN),
      endsAt: resolveLocalInstant(WEEK, '20:00', BERLIN),
      placedBy: 'AUTO',
    };
    const { plans } = autoPlaceFlexibleOccurrences({
      blocks: [block({ timesPerWeek: 1 })],
      weekStarts: [WEEK],
      placements: [autoPlacement],
      busy: [
        {
          startsAt: resolveLocalInstant(WEEK, '18:00', BERLIN),
          endsAt: resolveLocalInstant(WEEK, '20:00', BERLIN),
        },
      ],
      availability: availabilityFor(WEEK, '2026-04-05'),
      now: beforeWeek,
      timeZone: BERLIN,
    });
    expect(plans).toHaveLength(1);
    expect(localTimeOf(plans[0].startsAt as Date, BERLIN)).toBe('21:00');
  });

  it('keeps a non-conflicting AUTO placement untouched', () => {
    const autoPlacement: FlexiblePlacementState = {
      flexibleBlockId: 'gym',
      weekStart: WEEK,
      occurrence: 1,
      startsAt: resolveLocalInstant(WEEK, '21:00', BERLIN),
      endsAt: resolveLocalInstant(WEEK, '23:00', BERLIN),
      placedBy: 'AUTO',
    };
    const { plans } = autoPlaceFlexibleOccurrences({
      blocks: [block({ timesPerWeek: 1 })],
      weekStarts: [WEEK],
      placements: [autoPlacement],
      busy: [],
      availability: availabilityFor(WEEK, '2026-04-05'),
      now: beforeWeek,
      timeZone: BERLIN,
    });
    expect(plans).toEqual([]);
  });

  it('warns when no slot exists in the week', () => {
    const { plans } = autoPlaceFlexibleOccurrences({
      blocks: [block({ timesPerWeek: 2, allowedWeekdays: ['MONDAY'], durationMinutes: 60 })],
      weekStarts: [WEEK],
      placements: [],
      busy: [
        {
          startsAt: resolveLocalInstant(WEEK, '00:00', BERLIN),
          endsAt: resolveLocalInstant('2026-03-31', '00:00', BERLIN),
        },
      ],
      availability: availabilityFor(WEEK, '2026-04-05'),
      now: beforeWeek,
      timeZone: BERLIN,
    });
    expect(plans).toHaveLength(2);
    expect(
      plans.every((plan) => plan.startsAt === null && plan.warning === 'FLEXIBLE_UNPLACED'),
    ).toBe(true);
  });

  it('only places today or later and after now', () => {
    const now = resolveLocalInstant('2026-04-01', '12:00', BERLIN);
    const { plans } = autoPlaceFlexibleOccurrences({
      blocks: [block({ timesPerWeek: 1 })],
      weekStarts: [WEEK],
      placements: [],
      busy: [],
      availability: availabilityFor(WEEK, '2026-04-05'),
      now,
      timeZone: BERLIN,
    });
    expect(localDateOf(plans[0].startsAt as Date, BERLIN)).toBe('2026-04-01');
    expect(localTimeOf(plans[0].startsAt as Date, BERLIN)).toBe('21:00');
  });

  it('keeps the exact duration on spring and autumn DST days', () => {
    for (const weekStart of ['2026-03-23', '2026-10-19']) {
      const {
        plans: [plan],
      } = autoPlaceFlexibleOccurrences({
        blocks: [
          block({
            timesPerWeek: 1,
            allowedWeekdays: ['SUNDAY'],
            durationMinutes: 120,
            windowStart: '01:00',
            windowEnd: '04:00',
          }),
        ],
        weekStarts: [weekStart],
        placements: [],
        busy: [],
        availability: availabilityFor(weekStart, weekStart),
        now: resolveLocalInstant(weekStart, '00:00', BERLIN),
        timeZone: BERLIN,
      });
      expect(plan.startsAt).not.toBeNull();
      expect(plan.endsAt).not.toBeNull();
      if (!plan.startsAt || !plan.endsAt) throw new Error('expected a placement');
      expect(plan.endsAt.getTime() - plan.startsAt.getTime()).toBe(120 * 60_000);
      const startMinutes = localTimeToMinutes(localTimeOf(plan.startsAt, BERLIN));
      const endMinutes = localTimeToMinutes(localTimeOf(plan.endsAt, BERLIN));
      expect(startMinutes).toBeGreaterThanOrEqual(60);
      expect(endMinutes).toBeLessThanOrEqual(4 * 60);
    }
  });

  it('plans the current and next week in order', () => {
    expect(planningWeekStarts('2026-04-01', 'MONDAY')).toEqual(['2026-03-30', '2026-04-06']);
    expect(planningWeekStarts('2026-04-01', 'SUNDAY')).toEqual(['2026-03-29', '2026-04-05']);
  });
});
