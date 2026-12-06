import { WEEKDAYS, type Weekday } from '@fokuslah/shared';

export interface AvailabilityMergeRule {
  weekday: Weekday;
  startTime: string;
  endTime: string;
  isPreferred: boolean;
  effectiveFrom: string | null;
  effectiveTo: string | null;
}

const WEEKDAY_ORDER = new Map(WEEKDAYS.map((day, index) => [day, index]));

/**
 * Joins contiguous same-day availability windows that share the same
 * preference and effective range. Overlapping windows are left for the
 * overlap validator; cross-midnight windows are not merged because their
 * weekday semantics differ.
 */
export function mergeAvailabilityWindows(
  windows: readonly AvailabilityMergeRule[],
): AvailabilityMergeRule[] {
  const groups = new Map<string, AvailabilityMergeRule[]>();
  for (const window of windows) {
    const key = [
      window.weekday,
      window.isPreferred,
      window.effectiveFrom ?? '',
      window.effectiveTo ?? '',
    ].join('|');
    const group = groups.get(key);
    if (group) group.push(window);
    else groups.set(key, [window]);
  }

  const merged: AvailabilityMergeRule[] = [];
  for (const group of groups.values()) {
    group.sort((a, b) => a.startTime.localeCompare(b.startTime));
    const first = group[0];
    if (!first) continue;
    let current = { ...first };
    for (const next of group.slice(1)) {
      const merges =
        current.endTime === next.startTime &&
        current.startTime < current.endTime &&
        current.endTime !== '00:00';
      if (merges) current = { ...current, endTime: next.endTime };
      else {
        merged.push(current);
        current = { ...next };
      }
    }
    merged.push(current);
  }

  return merged.sort(
    (a, b) =>
      (WEEKDAY_ORDER.get(a.weekday) ?? 0) - (WEEKDAY_ORDER.get(b.weekday) ?? 0) ||
      a.startTime.localeCompare(b.startTime),
  );
}
