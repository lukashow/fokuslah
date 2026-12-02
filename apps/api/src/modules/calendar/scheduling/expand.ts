import { DEFAULT_AVAILABILITY } from '@fokuslah/shared';
import {
  addLocalDays,
  eachLocalDate,
  localTimeToMinutes,
  resolveLocalInstant,
  resolveLocalMinutes,
  weekdayOfLocalDate,
  type LocalDate,
} from './time';
import type {
  AvailabilityOccurrence,
  AvailabilityRule,
  FixedBlockRule,
  Occurrence,
  RecurringRule,
} from './types';

export interface ExpansionRange {
  from: LocalDate;
  to: LocalDate;
  timeZone: string;
}

function appliesOn(
  rule: Pick<RecurringRule, 'effectiveFrom' | 'effectiveTo'>,
  localDate: LocalDate,
): boolean {
  if (rule.effectiveFrom && localDate < rule.effectiveFrom) return false;
  if (rule.effectiveTo && localDate > rule.effectiveTo) return false;
  return true;
}

/** BR-CAL-01: an end at or before the start belongs to the next local day. */
function endDateFor(localDate: LocalDate, startTime: string, endTime: string): LocalDate {
  return localTimeToMinutes(endTime) > localTimeToMinutes(startTime)
    ? localDate
    : addLocalDays(localDate, 1);
}

function occurrenceOf(
  localDate: LocalDate,
  startTime: string,
  endTime: string,
  timeZone: string,
): Occurrence {
  return {
    startsAt: resolveLocalInstant(localDate, startTime, timeZone),
    endsAt: resolveLocalInstant(endDateFor(localDate, startTime, endTime), endTime, timeZone),
  };
}

/**
 * BR-CAL-02: with no availability windows the default 08:00–22:00 applies to
 * every day. Otherwise each window expands on its own weekday inside the
 * effective date range (inclusive), starting inside `from..to`.
 */
export function expandAvailabilityWindows(
  windows: readonly AvailabilityRule[],
  range: ExpansionRange & { includeDefault?: boolean },
): AvailabilityOccurrence[] {
  const { from, to, timeZone } = range;
  const dates = eachLocalDate(from, to);

  if (windows.length === 0) {
    if (range.includeDefault === false) return [];
    return dates.map((localDate) => ({
      ...occurrenceOf(
        localDate,
        DEFAULT_AVAILABILITY.startTime,
        DEFAULT_AVAILABILITY.endTime,
        timeZone,
      ),
      isPreferred: DEFAULT_AVAILABILITY.isPreferred,
      isDefault: true,
    }));
  }

  const rangeStart = resolveLocalMinutes(from, 0, timeZone);
  const rangeEnd = resolveLocalMinutes(addLocalDays(to, 1), 0, timeZone);
  const occurrences: AvailabilityOccurrence[] = [];
  // A cross-midnight window belongs to the weekday it starts on, so look one
  // day before the range to keep the spill into `from` (BR-CAL-01).
  for (const localDate of eachLocalDate(addLocalDays(from, -1), to)) {
    const weekday = weekdayOfLocalDate(localDate);
    for (const window of windows) {
      if (window.weekday !== weekday || !appliesOn(window, localDate)) continue;
      const occurrence = occurrenceOf(localDate, window.startTime, window.endTime, timeZone);
      if (occurrence.startsAt >= rangeEnd || occurrence.endsAt <= rangeStart) continue;
      occurrences.push({
        ...occurrence,
        isPreferred: window.isPreferred,
        isDefault: false,
        ...(window.id ? { sourceId: window.id } : {}),
      });
    }
  }
  return occurrences.sort(byStart);
}

/** Expand fixed blocks on every matching weekday inside their effective range. */
export function expandFixedBlocks(
  blocks: readonly FixedBlockRule[],
  range: ExpansionRange,
): Occurrence[] {
  const { from, to, timeZone } = range;
  const rangeStart = resolveLocalMinutes(from, 0, timeZone);
  const rangeEnd = resolveLocalMinutes(addLocalDays(to, 1), 0, timeZone);
  const occurrences: Occurrence[] = [];
  for (const localDate of eachLocalDate(addLocalDays(from, -1), to)) {
    const weekday = weekdayOfLocalDate(localDate);
    for (const block of blocks) {
      if (!block.weekdays.includes(weekday) || !appliesOn(block, localDate)) continue;
      const occurrence = occurrenceOf(localDate, block.startTime, block.endTime, timeZone);
      if (occurrence.startsAt >= rangeEnd || occurrence.endsAt <= rangeStart) continue;
      occurrences.push({
        ...occurrence,
        ...(block.id ? { sourceId: block.id } : {}),
      });
    }
  }
  return occurrences.sort(byStart);
}

function byStart(a: Occurrence, b: Occurrence): number {
  return a.startsAt.getTime() - b.startsAt.getTime();
}
