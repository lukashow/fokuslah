import { Injectable, Logger } from '@nestjs/common';
import type { FlexiblePlacementSource } from '@fokuslah/shared';
import { Clock } from '../../common/clock/clock';
import { RealtimeEmitter } from '../../infrastructure/realtime/realtime-emitter';
import { CalendarRepository } from './calendar.repository';
import { toLocalTime } from './calendar.mappers';
import { expandAvailabilityWindows, expandFixedBlocks } from './scheduling/expand';
import { autoPlaceFlexibleOccurrences, planningWeekStarts } from './scheduling/placement';
import {
  addLocalDays,
  localTimeOf,
  localToday,
  resolveLocalMinutes,
  type LocalDate,
} from './scheduling/time';
import type {
  FlexiblePlacementPlan,
  FlexiblePlacementState,
  Interval,
  PlannedFlexiblePlacement,
} from './scheduling/types';

/** FR-CAL-05/07: recompute flexible placements and notify the owner's clients. */
@Injectable()
export class CalendarSchedulingService {
  private readonly logger = new Logger(CalendarSchedulingService.name);

  constructor(
    private readonly repository: CalendarRepository,
    private readonly realtime: RealtimeEmitter,
    private readonly clock: Clock,
  ) {}

  async runForUser(userId: string, weeks?: readonly LocalDate[]): Promise<void> {
    try {
      await this.placeForUser(userId, weeks);
    } catch (error) {
      // A failed background placement must never fail the mutation that triggered it.
      this.logger.error(`Calendar placement failed for ${userId}: ${String(error)}`);
    }
  }

  /** BR-CAL-07: daily pass for users whose local time is 00:30 (job every 15 min). */
  async runForAllUsers(): Promise<void> {
    const now = this.clock.now();
    const targets = await this.repository.listSchedulingTargets();
    for (const target of targets) {
      const [hour, minute] = localTimeOf(now, target.timezone).split(':').map(Number);
      if (hour !== 0 || minute < 30 || minute >= 45) continue;
      await this.runForUser(target.userId);
    }
  }

  private async placeForUser(userId: string, weeks?: readonly LocalDate[]): Promise<void> {
    const preferences = await this.repository.preferences(userId);
    const timeZone = preferences?.timezone ?? 'UTC';
    const weekStartsOn = preferences?.weekStartsOn ?? 'MONDAY';
    const now = this.clock.now();
    const plannedWeeks = weeks ?? planningWeekStarts(localToday(now, timeZone), weekStartsOn);
    const firstWeek = plannedWeeks[0];
    const lastWeek = plannedWeeks[plannedWeeks.length - 1];
    const range = { from: addLocalDays(firstWeek, -1), to: addLocalDays(lastWeek, 6), timeZone };

    const [availabilityRows, fixedRows, blockRows, placementRows, busyEvents, taskBlocks] =
      await Promise.all([
        this.repository.listAvailability(userId),
        this.repository.listFixedBlocks(userId),
        this.repository.listFlexibleBlocks(userId),
        this.repository.listPlacementsBetween(userId, firstWeek, lastWeek),
        this.repository.listBusyEvents(
          userId,
          this.instantOf(range.from, timeZone),
          this.instantOf(addLocalDays(range.to, 1), timeZone),
        ),
        this.repository.listPlannedTaskBlocks(
          userId,
          this.instantOf(range.from, timeZone),
          this.instantOf(addLocalDays(range.to, 1), timeZone),
        ),
      ]);

    const availability = expandAvailabilityWindows(
      availabilityRows.map((row) => ({
        id: row.id,
        weekday: row.weekday,
        startTime: toLocalTime(row.startTime),
        endTime: toLocalTime(row.endTime),
        isPreferred: row.isPreferred,
        effectiveFrom: row.effectiveFrom,
        effectiveTo: row.effectiveTo,
      })),
      range,
    );
    const fixed = expandFixedBlocks(
      fixedRows.map((row) => ({
        id: row.id,
        weekdays: row.weekdays,
        startTime: toLocalTime(row.startTime),
        endTime: toLocalTime(row.endTime),
        effectiveFrom: row.effectiveFrom,
        effectiveTo: row.effectiveTo,
      })),
      range,
    );

    const busy: Interval[] = [
      ...fixed,
      ...busyEvents
        .map((event) => ({
          startsAt: event.startsAt,
          endsAt: event.endsAt ?? event.startsAt,
        }))
        .filter((interval) => interval.endsAt > interval.startsAt),
      ...taskBlocks.map((block) => ({ startsAt: block.startsAt, endsAt: block.endsAt })),
    ];

    const placements: FlexiblePlacementState[] = placementRows.map((row) => ({
      flexibleBlockId: row.flexibleBlockId,
      weekStart: row.weekStart,
      occurrence: row.occurrence,
      startsAt: row.startsAt,
      endsAt: row.endsAt,
      placedBy: row.placedBy as FlexiblePlacementSource,
    }));

    const { plans } = autoPlaceFlexibleOccurrences({
      blocks: blockRows.map((row) => ({
        id: row.id,
        durationMinutes: row.durationMinutes,
        timesPerWeek: row.timesPerWeek,
        allowedWeekdays: row.allowedWeekdays,
        windowStart: toLocalTime(row.windowStart),
        windowEnd: toLocalTime(row.windowEnd),
        isActive: row.isActive,
      })),
      weekStarts: plannedWeeks,
      placements,
      busy,
      availability,
      now,
      timeZone,
    });

    const placed = plans.filter(isPlacedPlacement);
    await this.repository.upsertAutoPlacements(
      userId,
      placed.map((plan) => ({
        flexibleBlockId: plan.flexibleBlockId,
        weekStart: plan.weekStart,
        occurrence: plan.occurrence,
        startsAt: plan.startsAt,
        endsAt: plan.endsAt,
      })),
    );

    this.realtime.toUser(userId, 'calendar:updated', {
      from: firstWeek,
      to: addLocalDays(lastWeek, 6),
      reason: 'PLACEMENT',
    });
  }

  private instantOf(localDate: LocalDate, timeZone: string): Date {
    return resolveLocalMinutes(localDate, 0, timeZone);
  }
}

function isPlacedPlacement(plan: FlexiblePlacementPlan): plan is PlannedFlexiblePlacement {
  return plan.startsAt !== null && plan.endsAt !== null;
}
