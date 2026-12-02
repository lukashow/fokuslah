import { describe, expect, it } from 'vitest';
import { expandAvailabilityWindows, expandFixedBlocks } from './expand';
import { localDateOf, localTimeOf } from './time';
import type { AvailabilityRule, FixedBlockRule } from './types';

const BERLIN = 'Europe/Berlin';
const KUALA_LUMPUR = 'Asia/Kuala_Lumpur';
const range = { from: '2026-03-02', to: '2026-03-04', timeZone: BERLIN };

function availability(overrides: Partial<AvailabilityRule> = {}): AvailabilityRule {
  return {
    weekday: 'MONDAY',
    startTime: '09:00',
    endTime: '12:00',
    isPreferred: false,
    ...overrides,
  };
}

describe('availability expansion', () => {
  it('AC-CAL-02: a window starting in the spring gap expands after the transition', () => {
    const [occurrence] = expandAvailabilityWindows(
      [availability({ weekday: 'SUNDAY', startTime: '02:30', endTime: '03:30' })],
      { from: '2026-03-29', to: '2026-03-29', timeZone: BERLIN },
    );
    expect(occurrence.startsAt.toISOString()).toBe('2026-03-29T01:00:00.000Z');
    expect(occurrence.endsAt.toISOString()).toBe('2026-03-29T01:30:00.000Z');
    expect(localTimeOf(occurrence.startsAt, BERLIN)).toBe('03:00');
    expect(localTimeOf(occurrence.endsAt, BERLIN)).toBe('03:30');
  });

  it('applies the default availability when the user has none (BR-CAL-02)', () => {
    const occurrences = expandAvailabilityWindows([], range);
    expect(occurrences).toHaveLength(3);
    expect(occurrences.map((item) => item.isDefault)).toEqual([true, true, true]);
    expect(occurrences.every((item) => !item.isPreferred)).toBe(true);
    expect(occurrences.map((item) => localTimeOf(item.startsAt, BERLIN))).toEqual([
      '08:00',
      '08:00',
      '08:00',
    ]);
    expect(occurrences.map((item) => localTimeOf(item.endsAt, BERLIN))).toEqual([
      '22:00',
      '22:00',
      '22:00',
    ]);
  });

  it('can suppress the default (used when the API reports the default separately)', () => {
    expect(expandAvailabilityWindows([], { ...range, includeDefault: false })).toEqual([]);
  });

  it('expands only the matching weekday and effective dates', () => {
    const monday = availability({ id: 'w1', isPreferred: true });
    const allWeek = availability({
      weekday: 'WEDNESDAY',
      startTime: '18:00',
      endTime: '20:00',
      effectiveFrom: '2026-03-04',
    });
    const occurrences = expandAvailabilityWindows([monday, allWeek], {
      from: '2026-03-02',
      to: '2026-03-04',
      timeZone: BERLIN,
    });
    expect(occurrences.map((item) => [localTimeOf(item.startsAt, BERLIN), item.sourceId])).toEqual([
      ['09:00', 'w1'],
      ['18:00', undefined],
    ]);
    expect(occurrences[0].isPreferred).toBe(true);
    expect(occurrences[0].isDefault).toBe(false);
  });

  it('keeps a cross-midnight availability spill into the first day of the range', () => {
    const occurrences = expandAvailabilityWindows(
      [availability({ startTime: '22:00', endTime: '02:00' })],
      { from: '2026-03-03', to: '2026-03-03', timeZone: BERLIN },
    );
    expect(occurrences).toHaveLength(1);
    expect(localDateOf(occurrences[0].startsAt, BERLIN)).toBe('2026-03-02');
    expect(localTimeOf(occurrences[0].endsAt, BERLIN)).toBe('02:00');
  });

  it('wraps a cross-midnight window to the next local day', () => {
    const [occurrence] = expandAvailabilityWindows(
      [availability({ startTime: '22:00', endTime: '02:00' })],
      { from: '2026-03-02', to: '2026-03-02', timeZone: BERLIN },
    );
    expect(localTimeOf(occurrence.startsAt, BERLIN)).toBe('22:00');
    expect(localTimeOf(occurrence.endsAt, BERLIN)).toBe('02:00');
    expect(occurrence.endsAt.toISOString()).toBe('2026-03-03T01:00:00.000Z');
  });

  it('resolves same start and end as a 24-hour window', () => {
    const [occurrence] = expandAvailabilityWindows(
      [availability({ startTime: '08:00', endTime: '08:00' })],
      { from: '2026-03-02', to: '2026-03-02', timeZone: BERLIN },
    );
    expect(occurrence.endsAt.getTime() - occurrence.startsAt.getTime()).toBe(24 * 60 * 60 * 1000);
  });

  it('honours a fixed-offset timezone', () => {
    const [occurrence] = expandAvailabilityWindows([availability()], {
      from: '2026-03-02',
      to: '2026-03-02',
      timeZone: KUALA_LUMPUR,
    });
    expect(occurrence.startsAt.toISOString()).toBe('2026-03-02T01:00:00.000Z');
  });
});

describe('fixed block expansion', () => {
  const sleep: FixedBlockRule = {
    id: 'sleep',
    weekdays: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'],
    startTime: '23:30',
    endTime: '07:00',
  };

  it('AC-CAL-01: sleep expands from Monday 23:30 to Tuesday 07:00', () => {
    const occurrences = expandFixedBlocks([sleep], {
      from: '2026-03-02',
      to: '2026-03-03',
      timeZone: BERLIN,
    });
    const monday = occurrences.find((item) => localDateOf(item.startsAt, BERLIN) === '2026-03-02');
    expect(monday).toBeDefined();
    expect(localTimeOf(monday?.startsAt ?? new Date(0), BERLIN)).toBe('23:30');
    expect(localTimeOf(monday?.endsAt ?? new Date(0), BERLIN)).toBe('07:00');
    expect(monday?.startsAt.toISOString()).toBe('2026-03-02T22:30:00.000Z');
    expect(monday?.endsAt.toISOString()).toBe('2026-03-03T06:00:00.000Z');
  });

  it('keeps the cross-midnight spill into the first day of the range', () => {
    const occurrences = expandFixedBlocks([sleep], {
      from: '2026-03-03',
      to: '2026-03-03',
      timeZone: BERLIN,
    });
    expect(occurrences.map((item) => localDateOf(item.startsAt, BERLIN))).toEqual([
      '2026-03-02',
      '2026-03-03',
    ]);
    expect(localTimeOf(occurrences[0].endsAt, BERLIN)).toBe('07:00');
  });

  it('expands only listed weekdays inside the effective range', () => {
    const classBlock: FixedBlockRule = {
      weekdays: ['MONDAY', 'WEDNESDAY'],
      startTime: '10:00',
      endTime: '11:30',
      effectiveFrom: '2026-03-03',
      effectiveTo: '2026-03-04',
    };
    const occurrences = expandFixedBlocks([classBlock], {
      from: '2026-03-02',
      to: '2026-03-05',
      timeZone: BERLIN,
    });
    expect(occurrences.map((item) => item.startsAt.toISOString())).toEqual([
      '2026-03-04T09:00:00.000Z',
    ]);
  });
});
