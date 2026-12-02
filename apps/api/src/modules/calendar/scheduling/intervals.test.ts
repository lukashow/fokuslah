import { describe, expect, it } from 'vitest';
import {
  intersectIntervals,
  isCoveredByIntervals,
  mergeIntervals,
  overlaps,
  subtractIntervals,
  totalMinutes,
} from './intervals';
import type { Interval } from './types';

const at = (iso: string): Date => new Date(iso);
const range = (start: string, end: string): Interval => ({ startsAt: at(start), endsAt: at(end) });

describe('calendar interval algebra', () => {
  it('merges overlaps and adjacency into one range', () => {
    expect(
      mergeIntervals([
        range('2026-03-02T09:00:00Z', '2026-03-02T10:00:00Z'),
        range('2026-03-02T09:30:00Z', '2026-03-02T11:00:00Z'),
        range('2026-03-02T11:00:00Z', '2026-03-02T12:00:00Z'),
        range('2026-03-02T13:00:00Z', '2026-03-02T13:00:00Z'),
      ]),
    ).toEqual([range('2026-03-02T09:00:00Z', '2026-03-02T12:00:00Z')]);
  });

  it('treats touching endpoints as non-overlapping', () => {
    expect(
      overlaps(range('2026-03-02T09:00:00Z', '2026-03-02T10:00:00Z'), {
        startsAt: at('2026-03-02T10:00:00Z'),
        endsAt: at('2026-03-02T11:00:00Z'),
      }),
    ).toBe(false);
  });

  it('subtracts busy ranges and keeps the gaps', () => {
    const free = subtractIntervals(
      [range('2026-03-02T08:00:00Z', '2026-03-02T18:00:00Z')],
      [
        range('2026-03-02T09:00:00Z', '2026-03-02T10:00:00Z'),
        range('2026-03-02T12:00:00Z', '2026-03-02T14:30:00Z'),
        range('2026-03-02T20:00:00Z', '2026-03-02T21:00:00Z'),
      ],
    );
    expect(free).toEqual([
      range('2026-03-02T08:00:00Z', '2026-03-02T09:00:00Z'),
      range('2026-03-02T10:00:00Z', '2026-03-02T12:00:00Z'),
      range('2026-03-02T14:30:00Z', '2026-03-02T18:00:00Z'),
    ]);
    expect(totalMinutes(free)).toBe(60 + 120 + 210);
  });

  it('drops a fully blocked range and clamps partial blockers', () => {
    expect(
      subtractIntervals(
        [range('2026-03-02T09:00:00Z', '2026-03-02T10:00:00Z')],
        [range('2026-03-02T08:30:00Z', '2026-03-02T11:00:00Z')],
      ),
    ).toEqual([]);
    expect(
      subtractIntervals(
        [range('2026-03-02T09:00:00Z', '2026-03-02T10:00:00Z')],
        [range('2026-03-02T09:00:00Z', '2026-03-02T09:30:00Z')],
      ),
    ).toEqual([range('2026-03-02T09:30:00Z', '2026-03-02T10:00:00Z')]);
  });

  it('intersects two unions', () => {
    expect(
      intersectIntervals(
        [
          range('2026-03-02T08:00:00Z', '2026-03-02T12:00:00Z'),
          range('2026-03-02T14:00:00Z', '2026-03-02T16:00:00Z'),
        ],
        [
          range('2026-03-02T09:00:00Z', '2026-03-02T15:00:00Z'),
          range('2026-03-02T17:00:00Z', '2026-03-02T18:00:00Z'),
        ],
      ),
    ).toEqual([
      range('2026-03-02T09:00:00Z', '2026-03-02T12:00:00Z'),
      range('2026-03-02T14:00:00Z', '2026-03-02T15:00:00Z'),
    ]);
  });

  it('checks coverage across adjacent free ranges', () => {
    const free = [
      range('2026-03-02T09:00:00Z', '2026-03-02T10:00:00Z'),
      range('2026-03-02T10:00:00Z', '2026-03-02T11:00:00Z'),
    ];
    expect(isCoveredByIntervals(range('2026-03-02T09:30:00Z', '2026-03-02T10:30:00Z'), free)).toBe(
      true,
    );
    expect(isCoveredByIntervals(range('2026-03-02T09:30:00Z', '2026-03-02T11:30:00Z'), free)).toBe(
      false,
    );
    expect(
      isCoveredByIntervals(range('2026-03-02T09:00:00Z', '2026-03-02T11:00:00Z'), [
        free[0],
        range('2026-03-02T10:30:00Z', '2026-03-02T11:00:00Z'),
      ]),
    ).toBe(false);
  });
});
