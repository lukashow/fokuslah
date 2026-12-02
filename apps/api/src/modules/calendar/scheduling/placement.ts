import { SCHEDULING_STEP_MINUTES, getPeriodBounds, type Weekday } from '@fokuslah/shared';
import {
  addLocalDays,
  localDateOf,
  localTimeToMinutes,
  resolveLocalMinutes,
  weekdayOfLocalDate,
  type LocalDate,
} from './time';
import { mergeIntervals, overlaps } from './intervals';
import type {
  AvailabilityOccurrence,
  FlexibleBlockRule,
  FlexiblePlacementPlan,
  FlexiblePlacementState,
  Interval,
} from './types';

export interface PlacementInput {
  blocks: readonly FlexibleBlockRule[];
  /** Week starts aligned to the user's `weekStartsOn`, in planning order. */
  weekStarts: readonly LocalDate[];
  /** Existing placements for all flexible blocks (owner-scoped). */
  placements: readonly FlexiblePlacementState[];
  /** Fixed blocks, busy events and PLANNED task blocks (placements excluded). */
  busy: readonly Interval[];
  /** Expanded availability for the planning horizon, including the default. */
  availability: readonly AvailabilityOccurrence[];
  now: Date;
  timeZone: string;
}

interface Candidate {
  startsAt: Date;
  endsAt: Date;
  tier: number;
}

/**
 * BR-CAL-06/07: place unplaced occurrences and re-place conflicting `AUTO`
 * placements for the current and next week; `USER` placements never move.
 */
export interface PlacementResult {
  plans: FlexiblePlacementPlan[];
  /** BR-CAL-07: locked placements that overlap busy time or another placement. */
  conflictedUserPlacements: FlexiblePlacementState[];
}

export function autoPlaceFlexibleOccurrences(input: PlacementInput): PlacementResult {
  const { blocks, weekStarts, placements, busy, availability, now, timeZone } = input;

  const replan = new Set<FlexiblePlacementState>();
  for (const placement of placements) {
    if (placement.placedBy === 'USER') continue;
    if (!placement.startsAt || !placement.endsAt) {
      replan.add(placement);
      continue;
    }
    const { startsAt, endsAt } = placement;
    const conflicts = mergeIntervals([
      ...busy,
      ...intervalsOf(placements.filter((other) => other !== placement)),
    ]).some((item) => overlaps(item, { startsAt, endsAt }));
    if (conflicts) replan.add(placement);
  }

  const kept = placements.filter((placement) => !replan.has(placement));
  const occupied: Interval[] = mergeIntervals([...busy, ...intervalsOf(kept)]);

  const dayCounts = new Map<string, number>();
  for (const placement of kept) {
    if (!placement.startsAt) continue;
    const key = `${placement.flexibleBlockId}|${placement.weekStart}|${localDateOf(
      placement.startsAt,
      timeZone,
    )}`;
    dayCounts.set(key, (dayCounts.get(key) ?? 0) + 1);
  }

  const plans: FlexiblePlacementPlan[] = [];
  for (const block of blocks) {
    if (!block.isActive) continue;
    for (const weekStart of weekStarts) {
      for (let occurrence = 1; occurrence <= block.timesPerWeek; occurrence += 1) {
        const existing = placements.find(
          (item) =>
            item.flexibleBlockId === block.id &&
            item.weekStart === weekStart &&
            item.occurrence === occurrence,
        );
        if (existing?.placedBy === 'USER') continue;
        if (existing && !replan.has(existing)) continue;

        const plan = placeOccurrence({
          block,
          weekStart,
          occurrence,
          occupied,
          availability,
          dayCounts,
          now,
          timeZone,
        });
        plans.push(plan);
        if (plan.startsAt) {
          occupied.push({ startsAt: plan.startsAt, endsAt: plan.endsAt });
          const key = `${block.id}|${weekStart}|${localDateOf(plan.startsAt, timeZone)}`;
          dayCounts.set(key, (dayCounts.get(key) ?? 0) + 1);
        }
      }
    }
  }
  const conflictedUserPlacements = placements.filter((placement) => {
    if (placement.placedBy !== 'USER') return false;
    const interval = placementInterval(placement);
    if (!interval) return false;
    // Compare against everything except the placement itself; `occupied` is
    // merged, so rebuild from the sources to keep its own interval out.
    const others = mergeIntervals([
      ...busy,
      ...intervalsOf(kept.filter((other) => other !== placement)),
      ...plans.flatMap((plan) =>
        plan.startsAt ? [{ startsAt: plan.startsAt, endsAt: plan.endsAt }] : [],
      ),
    ]);
    return others.some((item) => overlaps(item, interval));
  });
  return { plans, conflictedUserPlacements };
}

interface PlaceOccurrenceInput {
  block: FlexibleBlockRule;
  weekStart: LocalDate;
  occurrence: number;
  occupied: Interval[];
  availability: readonly AvailabilityOccurrence[];
  dayCounts: Map<string, number>;
  now: Date;
  timeZone: string;
}

function placeOccurrence(input: PlaceOccurrenceInput): FlexiblePlacementPlan {
  const { block, weekStart, occurrence, occupied, availability, dayCounts, now, timeZone } = input;
  const today = localDateOf(now, timeZone);
  const windowStart = localTimeToMinutes(block.windowStart);
  const windowEnd = localTimeToMinutes(block.windowEnd);
  const latestStart = windowEnd - block.durationMinutes;
  const unplaced: FlexiblePlacementPlan = {
    flexibleBlockId: block.id,
    weekStart,
    occurrence,
    startsAt: null,
    endsAt: null,
    warning: 'FLEXIBLE_UNPLACED',
  };
  if (latestStart < windowStart || block.durationMinutes <= 0) return unplaced;

  const days = eachDayOfWeek(weekStart)
    .filter((date) => block.allowedWeekdays.includes(weekdayOfLocalDate(date)))
    .filter((date) => date >= today)
    .map((date) => ({ date, count: dayCounts.get(`${block.id}|${weekStart}|${date}`) ?? 0 }))
    .sort((a, b) => a.count - b.count || (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  for (const { date } of days) {
    const windowStartInstant = resolveLocalMinutes(date, windowStart, timeZone);
    const windowEndInstant = resolveLocalMinutes(date, windowEnd, timeZone);
    let best: Candidate | null = null;
    for (let start = windowStart; start <= latestStart; start += SCHEDULING_STEP_MINUTES) {
      const startsAt = resolveLocalMinutes(date, start, timeZone);
      if (startsAt < now) continue;
      // BR-CAL-05: an occurrence lasts exactly `durationMinutes` of real time,
      // even when its wall start sits on a DST transition day.
      const endsAt = new Date(startsAt.getTime() + block.durationMinutes * 60_000);
      // A resolved start can jump out of the wall window on a DST gap day.
      if (startsAt < windowStartInstant || endsAt > windowEndInstant) continue;
      const candidate = { startsAt, endsAt };
      if (occupied.some((item) => overlaps(item, candidate))) continue;
      const tier = availabilityTier(candidate, availability);
      if (
        !best ||
        tier < best.tier ||
        (tier === best.tier && startsAt.getTime() > best.startsAt.getTime())
      ) {
        best = { ...candidate, tier };
      }
    }
    if (best) {
      return {
        flexibleBlockId: block.id,
        weekStart,
        occurrence,
        startsAt: best.startsAt,
        endsAt: best.endsAt,
        placedBy: 'AUTO',
      };
    }
  }
  return unplaced;
}

/**
 * BR-CAL-06 tiers: 0 = no availability overlap, 1 = overlaps only
 * non-preferred windows, 2 = overlaps at least one preferred window (a slot
 * that covers the window partially counts as overlapping it).
 */
function availabilityTier(
  candidate: Interval,
  availability: readonly AvailabilityOccurrence[],
): number {
  const hitting = availability.filter((item) => overlaps(item, candidate));
  if (hitting.length === 0) return 0;
  return hitting.some((item) => item.isPreferred) ? 2 : 1;
}

function eachDayOfWeek(weekStart: LocalDate): LocalDate[] {
  return [0, 1, 2, 3, 4, 5, 6].map((offset) => addLocalDays(weekStart, offset));
}

/** BR-CAL-06: schedule the current and the next week. */
export function planningWeekStarts(
  today: LocalDate,
  weekStartsOn: Weekday,
): [LocalDate, LocalDate] {
  const current = getPeriodBounds('WEEKLY', today, weekStartsOn).startDate;
  return [current, addLocalDays(current, 7)];
}

function placementInterval(placement: FlexiblePlacementState): Interval | null {
  return placement.startsAt && placement.endsAt
    ? { startsAt: placement.startsAt, endsAt: placement.endsAt }
    : null;
}

function intervalsOf(placements: readonly FlexiblePlacementState[]): Interval[] {
  return placements.flatMap((placement) => {
    const interval = placementInterval(placement);
    return interval ? [interval] : [];
  });
}
