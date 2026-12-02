import type { Interval } from './types';

function byStart(a: Interval, b: Interval): number {
  return a.startsAt.getTime() - b.startsAt.getTime() || a.endsAt.getTime() - b.endsAt.getTime();
}

/** Drop zero/negative ranges, sort by start and coalesce overlaps and adjacency. */
export function mergeIntervals(intervals: readonly Interval[]): Interval[] {
  const sorted = intervals.filter((item) => item.endsAt > item.startsAt).sort(byStart);
  const merged: Interval[] = [];
  for (const item of sorted) {
    const last = merged[merged.length - 1];
    if (last && item.startsAt.getTime() <= last.endsAt.getTime()) {
      if (item.endsAt > last.endsAt) merged[merged.length - 1] = { ...last, endsAt: item.endsAt };
    } else {
      merged.push({ startsAt: item.startsAt, endsAt: item.endsAt });
    }
  }
  return merged;
}

/** Half-open overlap: touching endpoints do not overlap. */
export function overlaps(a: Interval, b: Interval): boolean {
  return a.startsAt < b.endsAt && b.startsAt < a.endsAt;
}

/** `[startsAt, endsAt)` of `base` minus the union of `blocking` ranges. */
export function subtractIntervals(
  base: readonly Interval[],
  blocking: readonly Interval[],
): Interval[] {
  const blockers = mergeIntervals(blocking);
  const result: Interval[] = [];
  for (const range of mergeIntervals(base)) {
    let cursor = range.startsAt;
    for (const blocker of blockers) {
      if (blocker.endsAt <= cursor) continue;
      if (blocker.startsAt >= range.endsAt) break;
      if (blocker.startsAt > cursor) result.push({ startsAt: cursor, endsAt: blocker.startsAt });
      if (blocker.endsAt > cursor) cursor = blocker.endsAt;
      if (cursor >= range.endsAt) break;
    }
    if (cursor < range.endsAt) result.push({ startsAt: cursor, endsAt: range.endsAt });
  }
  return result;
}

/** The intersection of two union-of-ranges sets. */
export function intersectIntervals(
  left: readonly Interval[],
  right: readonly Interval[],
): Interval[] {
  const a = mergeIntervals(left);
  const b = mergeIntervals(right);
  const result: Interval[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    const start = a[i].startsAt > b[j].startsAt ? a[i].startsAt : b[j].startsAt;
    const end = a[i].endsAt < b[j].endsAt ? a[i].endsAt : b[j].endsAt;
    if (start < end) result.push({ startsAt: start, endsAt: end });
    if (a[i].endsAt < b[j].endsAt) i += 1;
    else j += 1;
  }
  return result;
}

/** True when `inner` is fully inside the union of `coverage` (adjacency counts). */
export function isCoveredByIntervals(target: Interval, coverage: readonly Interval[]): boolean {
  if (target.endsAt <= target.startsAt) return true;
  let cursor = target.startsAt;
  for (const range of mergeIntervals(coverage)) {
    if (range.endsAt <= cursor) continue;
    if (range.startsAt > cursor) return false;
    cursor = range.endsAt > cursor ? range.endsAt : cursor;
    if (cursor >= target.endsAt) return true;
  }
  return false;
}

export function totalMinutes(intervals: readonly Interval[]): number {
  const milliseconds = intervals.reduce(
    (sum, item) => sum + Math.max(0, item.endsAt.getTime() - item.startsAt.getTime()),
    0,
  );
  return Math.round(milliseconds / 60_000);
}
