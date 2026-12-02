import { Injectable } from '@nestjs/common';
import type { z } from 'zod';
import {
  AvailabilityWindowListSchema,
  CalendarEventSchema,
  CalendarRangeQuery,
  CalendarViewSchema,
  CountdownListSchema,
  CreateCalendarEventInput,
  CreateFixedBlockInput,
  CreateFlexibleBlockInput,
  FlexibleBlockSchema,
  FlexiblePlacementSchema,
  FixedBlockSchema,
  FreeTimeResponseSchema,
  ReplaceAvailabilityWindowsInput,
  CreateTaskBlockInput,
  TaskBlockSchema,
  UpdateTaskBlockInput,
  UpdateCalendarEventInput,
  UpdateFixedBlockInput,
  UpdateFlexibleBlockInput,
  validTaskBlockWindow,
} from '@fokuslah/schemas';
import { SCHEDULING_STEP_MINUTES, type CalendarUpdateReason } from '@fokuslah/shared';
import { AppException } from '../../common/errors/app.exception';
import { Clock } from '../../common/clock/clock';
import { RealtimeEmitter } from '../../infrastructure/realtime/realtime-emitter';
import {
  CalendarRepository,
  type AvailabilityRow,
  type CalendarPreferences,
  type FlexiblePlacementRow,
} from './calendar.repository';
import { CalendarScheduleQueue } from './calendar-schedule.queue';
import {
  toAvailabilityWindow,
  toCalendarEvent,
  toFixedBlock,
  toFlexibleBlock,
  toFlexiblePlacement,
  toLocalTime,
  toTaskBlock,
} from './calendar.mappers';
import { entityCap, hasSlotConflict, isRangeAllowed, weekStartOf } from './calendar.rules';
import { findAvailabilityOverlaps } from './scheduling/availability-overlap';
import { expandAvailabilityWindows, expandFixedBlocks } from './scheduling/expand';
import { computeFreeTime } from './scheduling/free-time';
import {
  intersectIntervals,
  isCoveredByIntervals,
  overlaps,
  subtractIntervals,
} from './scheduling/intervals';
import { planningWeekStarts } from './scheduling/placement';
import {
  addLocalDays,
  localDateOf,
  localToday,
  resolveLocalMinutes,
  type LocalDate,
} from './scheduling/time';
import type { AvailabilityOccurrence, Interval } from './scheduling/types';

type AvailabilityBody = z.input<typeof AvailabilityWindowListSchema>;
type AvailabilityWindowBody = AvailabilityBody[number];
type FixedBlockBody = z.input<typeof FixedBlockSchema>;
type FlexibleBlockBody = z.input<typeof FlexibleBlockSchema>;
type FlexiblePlacementBody = z.input<typeof FlexiblePlacementSchema>;
type CalendarEventBody = z.input<typeof CalendarEventSchema>;
type TaskBlockBody = z.input<typeof TaskBlockSchema>;
type CalendarViewBody = z.input<typeof CalendarViewSchema>;
type FreeTimeBody = z.input<typeof FreeTimeResponseSchema>;
type CountdownListBody = z.input<typeof CountdownListSchema>;

export interface CalendarOccurrenceView {
  startsAt: Date;
  endsAt: Date;
}

@Injectable()
export class CalendarService {
  constructor(
    private readonly repository: CalendarRepository,
    private readonly schedule: CalendarScheduleQueue,
    private readonly realtime: RealtimeEmitter,
    private readonly clock: Clock,
  ) {}

  // ---- Availability -------------------------------------------------------

  async getAvailability(userId: string): Promise<AvailabilityBody> {
    const rows = await this.repository.listAvailability(userId);
    return rows.map((row) => toAvailabilityWindow(row) as AvailabilityWindowBody);
  }

  async replaceAvailability(
    userId: string,
    input: ReplaceAvailabilityWindowsInput,
  ): Promise<AvailabilityBody> {
    if (input.windows.length > entityCap('availability')) {
      throw new AppException('AVAILABILITY_LIMIT');
    }
    const overlapsFound = findAvailabilityOverlaps(
      input.windows.map((window) => ({
        weekday: window.weekday,
        startTime: window.startTime,
        endTime: window.endTime,
        isPreferred: window.isPreferred,
        effectiveFrom: window.effectiveFrom ?? null,
        effectiveTo: window.effectiveTo ?? null,
      })),
    );
    if (overlapsFound.length > 0) throw new AppException('AVAILABILITY_OVERLAP');

    const rows = await this.repository.replaceAvailability(
      userId,
      input.windows.map((window) => ({
        weekday: window.weekday,
        startTime: window.startTime,
        endTime: window.endTime,
        isPreferred: window.isPreferred,
        effectiveFrom: window.effectiveFrom ?? null,
        effectiveTo: window.effectiveTo ?? null,
      })),
    );
    await this.changed(userId, 'INPUT_CHANGED');
    return rows.map((row) => toAvailabilityWindow(row) as AvailabilityWindowBody);
  }

  // ---- Fixed blocks -------------------------------------------------------

  async listFixedBlocks(userId: string): Promise<FixedBlockBody[]> {
    const rows = await this.repository.listFixedBlocks(userId);
    return rows.map((row) => toFixedBlock(row) as FixedBlockBody);
  }

  async createFixedBlock(userId: string, input: CreateFixedBlockInput): Promise<FixedBlockBody> {
    const total = await this.repository.countFixedBlocks(userId);
    if (total >= entityCap('fixed')) throw new AppException('FIXED_BLOCK_LIMIT');
    const row = await this.repository.createFixedBlock(userId, {
      title: input.title,
      category: input.category,
      weekdays: input.weekdays,
      startTime: input.startTime,
      endTime: input.endTime,
      effectiveFrom: input.effectiveFrom ?? null,
      effectiveTo: input.effectiveTo ?? null,
      color: input.color,
    });
    await this.changed(userId, 'INPUT_CHANGED');
    return toFixedBlock(row) as FixedBlockBody;
  }

  async updateFixedBlock(
    userId: string,
    id: string,
    input: UpdateFixedBlockInput,
  ): Promise<FixedBlockBody> {
    const existing = await this.repository.findFixedBlock(userId, id);
    if (!existing) throw new AppException('FIXED_BLOCK_NOT_FOUND');
    const mergedFrom =
      input.effectiveFrom === undefined ? existing.effectiveFrom : input.effectiveFrom;
    const mergedTo = input.effectiveTo === undefined ? existing.effectiveTo : input.effectiveTo;
    if (mergedFrom && mergedTo && mergedFrom > mergedTo) {
      throw new AppException('VALIDATION_FAILED');
    }
    const row = await this.repository.updateFixedBlock(userId, id, {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.category !== undefined ? { category: input.category } : {}),
      ...(input.weekdays !== undefined ? { weekdays: input.weekdays } : {}),
      ...(input.startTime !== undefined ? { startTime: input.startTime } : {}),
      ...(input.endTime !== undefined ? { endTime: input.endTime } : {}),
      ...(input.effectiveFrom !== undefined ? { effectiveFrom: input.effectiveFrom } : {}),
      ...(input.effectiveTo !== undefined ? { effectiveTo: input.effectiveTo } : {}),
      ...(input.color !== undefined ? { color: input.color } : {}),
    });
    await this.changed(userId, 'INPUT_CHANGED');
    return toFixedBlock(row ?? existing) as FixedBlockBody;
  }

  async deleteFixedBlock(userId: string, id: string): Promise<void> {
    if (!(await this.repository.deleteFixedBlock(userId, id))) {
      throw new AppException('FIXED_BLOCK_NOT_FOUND');
    }
    await this.changed(userId, 'INPUT_CHANGED');
  }

  // ---- Flexible blocks ----------------------------------------------------

  async listFlexibleBlocks(userId: string): Promise<FlexibleBlockBody[]> {
    const rows = await this.repository.listFlexibleBlocks(userId);
    return rows.map((row) => toFlexibleBlock(row) as FlexibleBlockBody);
  }

  async createFlexibleBlock(
    userId: string,
    input: CreateFlexibleBlockInput,
  ): Promise<FlexibleBlockBody> {
    const total = await this.repository.countFlexibleBlocks(userId);
    if (total >= entityCap('flexible')) throw new AppException('FLEXIBLE_BLOCK_LIMIT');
    const row = await this.repository.createFlexibleBlock(userId, {
      title: input.title,
      category: input.category,
      durationMinutes: input.durationMinutes,
      timesPerWeek: input.timesPerWeek,
      allowedWeekdays: input.allowedWeekdays,
      windowStart: input.windowStart,
      windowEnd: input.windowEnd,
      color: input.color,
      isActive: input.isActive,
    });
    await this.changed(userId, 'INPUT_CHANGED');
    return toFlexibleBlock(row) as FlexibleBlockBody;
  }

  async updateFlexibleBlock(
    userId: string,
    id: string,
    input: UpdateFlexibleBlockInput,
  ): Promise<FlexibleBlockBody> {
    const existing = await this.repository.findFlexibleBlock(userId, id);
    if (!existing) throw new AppException('FLEXIBLE_BLOCK_NOT_FOUND');
    const start = input.windowStart ?? toLocalTime(existing.windowStart);
    const end = input.windowEnd ?? toLocalTime(existing.windowEnd);
    if (start >= end) throw new AppException('VALIDATION_FAILED');
    const row = await this.repository.updateFlexibleBlock(userId, id, {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.category !== undefined ? { category: input.category } : {}),
      ...(input.durationMinutes !== undefined ? { durationMinutes: input.durationMinutes } : {}),
      ...(input.timesPerWeek !== undefined ? { timesPerWeek: input.timesPerWeek } : {}),
      ...(input.allowedWeekdays !== undefined ? { allowedWeekdays: input.allowedWeekdays } : {}),
      ...(input.windowStart !== undefined ? { windowStart: input.windowStart } : {}),
      ...(input.windowEnd !== undefined ? { windowEnd: input.windowEnd } : {}),
      ...(input.color !== undefined ? { color: input.color } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    });
    // FR-CAL-04: regenerating the template invalidates future automatic slots.
    if (
      input.durationMinutes !== undefined ||
      input.timesPerWeek !== undefined ||
      input.allowedWeekdays !== undefined ||
      input.windowStart !== undefined ||
      input.windowEnd !== undefined ||
      input.isActive !== undefined
    ) {
      await this.repository.deleteFuturePlacements(userId, id, this.clock.now());
    }
    await this.changed(userId, 'INPUT_CHANGED');
    return toFlexibleBlock(row ?? existing) as FlexibleBlockBody;
  }

  async deleteFlexibleBlock(userId: string, id: string): Promise<void> {
    if (!(await this.repository.deleteFlexibleBlock(userId, id))) {
      throw new AppException('FLEXIBLE_BLOCK_NOT_FOUND');
    }
    await this.changed(userId, 'INPUT_CHANGED');
  }

  async updatePlacement(
    userId: string,
    id: string,
    startsAtInput: string,
  ): Promise<FlexiblePlacementBody> {
    const placement = await this.repository.findPlacement(userId, id);
    if (!placement) throw new AppException('FLEXIBLE_PLACEMENT_NOT_FOUND');
    const block = await this.repository.findFlexibleBlock(userId, placement.flexibleBlockId);
    if (!block) throw new AppException('FLEXIBLE_BLOCK_NOT_FOUND');
    const preferences = await this.preferences(userId);
    const startsAt = new Date(startsAtInput);
    const localDate = localDateOf(startsAt, preferences.timezone);
    if (weekStartOf(localDate, preferences.weekStartsOn) !== placement.weekStart) {
      throw new AppException('VALIDATION_FAILED');
    }
    if (startsAt.getTime() % (SCHEDULING_STEP_MINUTES * 60_000) !== 0) {
      throw new AppException('VALIDATION_FAILED');
    }
    const endsAt = new Date(startsAt.getTime() + block.durationMinutes * 60_000);
    // BR-CAL-05: the occurrence must lie inside its own week.
    const weekEnd = resolveLocalMinutes(
      addLocalDays(placement.weekStart, 7),
      0,
      preferences.timezone,
    );
    if (endsAt > weekEnd) throw new AppException('VALIDATION_FAILED');
    const blocking = await this.blockingIntervals(userId, startsAt, endsAt, id);
    if (hasSlotConflict({ startsAt, endsAt }, blocking)) {
      throw new AppException('CALENDAR_SLOT_CONFLICT');
    }
    const row = await this.repository.updatePlacement(userId, id, {
      startsAt,
      endsAt,
      placedBy: 'USER',
    });
    if (!row) throw new AppException('FLEXIBLE_PLACEMENT_NOT_FOUND');
    await this.changed(userId, 'INPUT_CHANGED');
    return toFlexiblePlacement(row) as FlexiblePlacementBody;
  }

  async clearPlacement(userId: string, id: string): Promise<FlexiblePlacementBody> {
    const placement = await this.repository.findPlacement(userId, id);
    if (!placement) throw new AppException('FLEXIBLE_PLACEMENT_NOT_FOUND');
    await this.repository.updatePlacement(userId, id, {
      startsAt: null,
      endsAt: null,
      placedBy: 'AUTO',
    });
    await this.changed(userId, 'INPUT_CHANGED');
    const refreshed = await this.repository.findPlacement(userId, id);
    return toFlexiblePlacement(refreshed ?? placement) as FlexiblePlacementBody;
  }

  // ---- Calendar events ----------------------------------------------------

  async listEvents(userId: string, query: CalendarRangeQuery): Promise<CalendarEventBody[]> {
    this.assertRange(query.from, query.to);
    const preferences = await this.preferences(userId);
    const rows = await this.repository.listEventsBetween(
      userId,
      resolveLocalMinutes(query.from, 0, preferences.timezone),
      resolveLocalMinutes(addLocalDays(query.to, 1), 0, preferences.timezone),
    );
    return rows.map((row) => toCalendarEvent(row) as CalendarEventBody);
  }

  async createEvent(userId: string, input: CreateCalendarEventInput): Promise<CalendarEventBody> {
    const row = await this.repository.createEvent(userId, {
      title: input.title,
      description: input.description ?? null,
      startsAt: new Date(input.startsAt),
      endsAt: input.endsAt ? new Date(input.endsAt) : null,
      allDay: input.allDay,
      isCountdown: input.isCountdown,
      isBusy: input.isBusy ?? !input.allDay,
      color: input.color,
    });
    await this.changedForEvent(userId, row.startsAt, row.endsAt ?? row.startsAt);
    return toCalendarEvent(row) as CalendarEventBody;
  }

  async updateEvent(
    userId: string,
    id: string,
    input: UpdateCalendarEventInput,
  ): Promise<CalendarEventBody> {
    const existing = await this.repository.findEvent(userId, id);
    if (!existing) throw new AppException('CALENDAR_EVENT_NOT_FOUND');
    const startsAt = input.startsAt ? new Date(input.startsAt) : existing.startsAt;
    const endsAt =
      input.endsAt === undefined
        ? existing.endsAt
        : input.endsAt === null
          ? null
          : new Date(input.endsAt);
    if (endsAt && endsAt < startsAt) throw new AppException('VALIDATION_FAILED');
    const allDay = input.allDay ?? existing.allDay;
    const isBusy = input.isBusy ?? (input.allDay !== undefined ? !allDay : existing.isBusy);
    const row = await this.repository.updateEvent(userId, id, {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.startsAt !== undefined ? { startsAt } : {}),
      ...(input.endsAt !== undefined ? { endsAt } : {}),
      ...(input.allDay !== undefined ? { allDay } : {}),
      ...(input.isCountdown !== undefined ? { isCountdown: input.isCountdown } : {}),
      isBusy,
      ...(input.color !== undefined ? { color: input.color } : {}),
    });
    if (!row) throw new AppException('CALENDAR_EVENT_NOT_FOUND');
    await this.changedForEvent(userId, startsAt, endsAt ?? startsAt);
    return toCalendarEvent(row) as CalendarEventBody;
  }

  async deleteEvent(userId: string, id: string): Promise<void> {
    const existing = await this.repository.findEvent(userId, id);
    if (!existing) throw new AppException('CALENDAR_EVENT_NOT_FOUND');
    await this.repository.deleteEvent(userId, id);
    await this.changedForEvent(userId, existing.startsAt, existing.endsAt ?? existing.startsAt);
  }

  // ---- Task blocks --------------------------------------------------------

  async createTaskBlock(userId: string, input: CreateTaskBlockInput): Promise<TaskBlockBody> {
    const task = await this.repository.findOwnedTask(userId, input.taskId);
    if (!task) throw new AppException('TASK_NOT_FOUND');
    // BR-CAL-04: only an owned, non-DRAFT, non-DONE task can get a block.
    if (task.status === 'DRAFT' || task.status === 'DONE') {
      throw new AppException('VALIDATION_FAILED');
    }
    const startsAt = new Date(input.startsAt);
    const endsAt = new Date(input.endsAt);
    if (!validTaskBlockWindow(input.startsAt, input.endsAt)) {
      throw new AppException('VALIDATION_FAILED');
    }
    if (await this.repository.findOverlappingPlannedBlock(userId, startsAt, endsAt)) {
      throw new AppException('TASK_BLOCK_OVERLAP');
    }
    const outsideAvailability = await this.isOutsideFreeTime(userId, startsAt, endsAt);
    const row = await this.repository.createTaskBlock(userId, {
      taskId: input.taskId,
      startsAt,
      endsAt,
      outsideAvailability,
    });
    await this.changedForBlock(userId, startsAt, endsAt, 'INPUT_CHANGED');
    return toTaskBlock(row) as TaskBlockBody;
  }

  async updateTaskBlock(
    userId: string,
    id: string,
    input: UpdateTaskBlockInput,
  ): Promise<TaskBlockBody> {
    const block = await this.repository.findTaskBlock(userId, id);
    if (!block) throw new AppException('TASK_BLOCK_NOT_FOUND');
    const startsAt = input.startsAt ? new Date(input.startsAt) : block.startsAt;
    const endsAt = input.endsAt ? new Date(input.endsAt) : block.endsAt;
    const timeChanged = input.startsAt !== undefined || input.endsAt !== undefined;
    if (timeChanged && block.status !== 'PLANNED') {
      throw new AppException('TASK_BLOCK_INVALID_STATUS');
    }
    if (!validTaskBlockWindow(startsAt.toISOString(), endsAt.toISOString())) {
      throw new AppException('VALIDATION_FAILED');
    }
    if (input.status !== undefined && input.status !== block.status) {
      this.assertTaskBlockTransition(block.status, input.status, startsAt, this.clock.now());
    }
    if (
      timeChanged &&
      (await this.repository.findOverlappingPlannedBlock(userId, startsAt, endsAt, id))
    ) {
      throw new AppException('TASK_BLOCK_OVERLAP');
    }
    const outsideAvailability = timeChanged
      ? await this.isOutsideFreeTime(userId, startsAt, endsAt, id)
      : block.outsideAvailability;
    const row = await this.repository.updateTaskBlock(userId, id, {
      ...(timeChanged ? { startsAt, endsAt } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      outsideAvailability,
      // Moving/resizing a scheduled block locks it (BR-CAL-04).
      ...(timeChanged && block.source === 'AUTO' ? { isLocked: true } : {}),
    });
    if (!row) throw new AppException('TASK_BLOCK_NOT_FOUND');
    await this.changed(
      userId,
      input.status !== undefined && !timeChanged ? 'STATUS' : 'INPUT_CHANGED',
    );
    return toTaskBlock(row) as TaskBlockBody;
  }

  async deleteTaskBlock(userId: string, id: string): Promise<void> {
    if (!(await this.repository.deleteTaskBlock(userId, id))) {
      throw new AppException('TASK_BLOCK_NOT_FOUND');
    }
    await this.changed(userId, 'INPUT_CHANGED');
  }

  private assertTaskBlockTransition(from: string, to: string, startsAt: Date, now: Date): void {
    const allowed =
      (from === 'PLANNED' && (to === 'DONE' || to === 'CANCELLED' || to === 'MISSED')) ||
      (from === 'MISSED' && to === 'DONE') ||
      (from === 'DONE' && to === 'PLANNED' && startsAt > now);
    if (!allowed) throw new AppException('TASK_BLOCK_INVALID_STATUS');
  }

  /** BR-CAL-03/04: the block is fully inside free focus time on its days. */
  private async isOutsideFreeTime(
    userId: string,
    startsAt: Date,
    endsAt: Date,
    excludeBlockId?: string,
  ): Promise<boolean> {
    const preferences = await this.preferences(userId);
    const from = addLocalDays(localDateOf(startsAt, preferences.timezone), -1);
    const to = addLocalDays(localDateOf(endsAt, preferences.timezone), 1);
    const [availability, fixed, events, taskBlocks, placements] = await Promise.all([
      this.expandAvailability(userId, preferences.timezone, from, to),
      this.expandFixed(userId, preferences.timezone, from, to),
      this.repository.listBusyEvents(userId, startsAt, endsAt),
      this.repository.listPlannedTaskBlocks(userId, startsAt, endsAt),
      this.repository.listPlacementsBetween(
        userId,
        weekStartOf(from, preferences.weekStartsOn),
        weekStartOf(to, preferences.weekStartsOn),
      ),
    ]);
    const busy: Interval[] = [
      ...fixed,
      ...events
        .map((event) => ({ startsAt: event.startsAt, endsAt: event.endsAt ?? event.startsAt }))
        .filter((interval) => interval.endsAt > interval.startsAt),
      ...taskBlocks
        .filter((block) => block.id !== excludeBlockId)
        .map((block) => ({ startsAt: block.startsAt, endsAt: block.endsAt })),
      ...placements.flatMap((row) =>
        row.startsAt && row.endsAt ? [{ startsAt: row.startsAt, endsAt: row.endsAt }] : [],
      ),
    ];
    const free = computeFreeTime({
      availability,
      busy,
      from,
      to,
      timeZone: preferences.timezone,
      // BR-CAL-04 is about availability, not the wall clock: a block earlier
      // today is not "outside availability" just because it already started.
      now: resolveLocalMinutes(from, 0, preferences.timezone),
    });
    return !isCoveredByIntervals({ startsAt, endsAt }, free.intervals);
  }

  // ---- Aggregated view ----------------------------------------------------

  async view(userId: string, query: CalendarRangeQuery): Promise<CalendarViewBody> {
    this.assertRange(query.from, query.to);
    const preferences = await this.preferences(userId);
    const now = this.clock.now();
    const fromInstant = resolveLocalMinutes(query.from, 0, preferences.timezone);
    const toInstant = resolveLocalMinutes(addLocalDays(query.to, 1), 0, preferences.timezone);

    const [availability, fixedRows, events, taskBlocks, sessions, placements, blocks] =
      await Promise.all([
        this.expandAvailability(userId, preferences.timezone, query.from, query.to),
        this.repository.listFixedBlocks(userId),
        this.repository.listEventsBetween(userId, fromInstant, toInstant),
        this.repository.listTaskBlocksBetween(userId, fromInstant, toInstant),
        this.repository.listEndedSessions(userId, fromInstant, toInstant),
        this.repository.listPlacementsBetween(
          userId,
          weekStartOf(query.from, preferences.weekStartsOn),
          weekStartOf(query.to, preferences.weekStartsOn),
        ),
        this.repository.listFlexibleBlocks(userId),
      ]);
    const fixed = this.expandFixedRows(fixedRows, preferences.timezone, query.from, query.to);

    const placed = placements.filter(
      (row): row is FlexiblePlacementRow & { startsAt: Date; endsAt: Date } =>
        row.startsAt !== null && row.endsAt !== null,
    );
    const busyWithoutPlacements: Interval[] = [
      ...fixed,
      ...events
        .filter((event) => event.isBusy)
        .map((event) => ({ startsAt: event.startsAt, endsAt: event.endsAt ?? event.startsAt }))
        .filter((interval) => interval.endsAt > interval.startsAt),
      ...taskBlocks
        .filter((block) => block.status === 'PLANNED')
        .map((block) => ({ startsAt: block.startsAt, endsAt: block.endsAt })),
    ];
    const busy: Interval[] = [
      ...busyWithoutPlacements,
      ...placed.map((row) => ({ startsAt: row.startsAt, endsAt: row.endsAt })),
    ];
    const free = computeFreeTime({
      availability,
      busy,
      from: query.from,
      to: query.to,
      timeZone: preferences.timezone,
      now,
    });
    const flexibleById = new Map(blocks.map((block) => [block.id, block]));
    const fixedById = new Map(fixedRows.map((block) => [block.id, block]));

    return {
      from: query.from,
      to: query.to,
      availability: availability.map((occurrence) => ({
        startsAt: occurrence.startsAt,
        endsAt: occurrence.endsAt,
        isPreferred: occurrence.isPreferred,
        isDefault: occurrence.isDefault,
      })),
      fixed: fixed.map((occurrence) => {
        const source = occurrence.sourceId ? fixedById.get(occurrence.sourceId) : undefined;
        return {
          id: source?.id ?? '',
          title: source?.title ?? '',
          category: source?.category ?? 'OTHER',
          color: source?.color ?? 'blue',
          startsAt: occurrence.startsAt,
          endsAt: occurrence.endsAt,
        };
      }),
      events: events.map((event) => toCalendarEvent(event) as CalendarEventBody),
      flexible: placements.map((row) => {
        const block = flexibleById.get(row.flexibleBlockId);
        const conflict = block
          ? this.placementConflict(row, block, busyWithoutPlacements, placements)
          : false;
        return {
          id: row.id,
          flexibleBlockId: row.flexibleBlockId,
          title: block?.title ?? '',
          category: block?.category ?? 'OTHER',
          color: block?.color ?? 'blue',
          weekStart: row.weekStart,
          occurrence: row.occurrence,
          startsAt: row.startsAt,
          endsAt: row.endsAt,
          placedBy: row.placedBy,
          hasConflict: conflict,
          warning: row.startsAt === null ? 'FLEXIBLE_UNPLACED' : null,
        };
      }),
      taskBlocks: taskBlocks.map((block) => ({
        id: block.id,
        taskId: block.taskId,
        title: block.taskTitle,
        status: block.status,
        startsAt: block.startsAt,
        endsAt: block.endsAt,
        isLocked: block.isLocked,
        outsideAvailability: block.outsideAvailability,
      })),
      sessions: sessions.map((session) => ({
        id: session.id,
        startsAt: session.startedAt,
        endsAt: session.endedAt ?? session.startedAt,
        productiveMinutes: Math.round((session.metrics?.productiveSeconds ?? 0) / 60),
        productivityPercent: session.metrics?.productivityPercent ?? null,
      })),
      freeMinutesByDay: free.freeMinutesByDay,
    } as CalendarViewBody;
  }

  async freeTime(userId: string, query: CalendarRangeQuery): Promise<FreeTimeBody> {
    this.assertRange(query.from, query.to);
    const preferences = await this.preferences(userId);
    const now = this.clock.now();
    const fromInstant = resolveLocalMinutes(query.from, 0, preferences.timezone);
    const toInstant = resolveLocalMinutes(addLocalDays(query.to, 1), 0, preferences.timezone);
    const [availability, fixed, events, taskBlocks, placements] = await Promise.all([
      this.expandAvailability(userId, preferences.timezone, query.from, query.to),
      this.expandFixed(userId, preferences.timezone, query.from, query.to),
      this.repository.listBusyEvents(userId, fromInstant, toInstant),
      this.repository.listPlannedTaskBlocks(userId, fromInstant, toInstant),
      this.repository.listPlacementsBetween(
        userId,
        weekStartOf(query.from, preferences.weekStartsOn),
        weekStartOf(query.to, preferences.weekStartsOn),
      ),
    ]);
    const busy: Interval[] = [
      ...fixed,
      ...events
        .map((event) => ({ startsAt: event.startsAt, endsAt: event.endsAt ?? event.startsAt }))
        .filter((interval) => interval.endsAt > interval.startsAt),
      ...taskBlocks.map((block) => ({ startsAt: block.startsAt, endsAt: block.endsAt })),
      ...placements.flatMap((row) =>
        row.startsAt && row.endsAt ? [{ startsAt: row.startsAt, endsAt: row.endsAt }] : [],
      ),
    ];
    const free = computeFreeTime({
      availability,
      busy,
      from: query.from,
      to: query.to,
      timeZone: preferences.timezone,
      now,
    });
    const preferred = availability.filter((item) => item.isPreferred);
    const preferredFree = computeFreeTime({
      availability: preferred,
      busy,
      from: query.from,
      to: query.to,
      timeZone: preferences.timezone,
      now,
    }).intervals;
    const intervals = splitByPreference(free.intervals, preferredFree);
    return {
      from: query.from,
      to: query.to,
      intervals,
      totalMinutes: free.totalMinutes,
    } as FreeTimeBody;
  }

  async countdowns(userId: string): Promise<CountdownListBody> {
    const rows = await this.repository.countdowns(userId, this.clock.now(), 3);
    return rows.map((row) => ({
      eventId: row.id,
      title: row.title,
      startsAt: row.startsAt,
    })) as CountdownListBody;
  }

  // ---- helpers ------------------------------------------------------------

  private assertRange(from: LocalDate, to: LocalDate): void {
    if (!isRangeAllowed(from, to)) throw new AppException('CALENDAR_RANGE_TOO_LARGE');
  }

  private async preferences(userId: string): Promise<CalendarPreferences> {
    return (
      (await this.repository.preferences(userId)) ?? {
        timezone: 'UTC',
        weekStartsOn: 'MONDAY',
      }
    );
  }

  private async expandAvailability(
    userId: string,
    timeZone: string,
    from: LocalDate,
    to: LocalDate,
  ): Promise<AvailabilityOccurrence[]> {
    const rows: AvailabilityRow[] = await this.repository.listAvailability(userId);
    return expandAvailabilityWindows(
      rows.map((row) => ({
        id: row.id,
        weekday: row.weekday,
        startTime: toLocalTime(row.startTime),
        endTime: toLocalTime(row.endTime),
        isPreferred: row.isPreferred,
        effectiveFrom: row.effectiveFrom,
        effectiveTo: row.effectiveTo,
      })),
      { from, to, timeZone },
    );
  }

  private async expandFixed(
    userId: string,
    timeZone: string,
    from: LocalDate,
    to: LocalDate,
  ): Promise<AvailabilityOccurrence[]> {
    return this.expandFixedRows(await this.repository.listFixedBlocks(userId), timeZone, from, to);
  }

  private expandFixedRows(
    rows: Awaited<ReturnType<CalendarRepository['listFixedBlocks']>>,
    timeZone: string,
    from: LocalDate,
    to: LocalDate,
  ): AvailabilityOccurrence[] {
    return expandFixedBlocks(
      rows.map((row) => ({
        id: row.id,
        weekdays: row.weekdays,
        startTime: toLocalTime(row.startTime),
        endTime: toLocalTime(row.endTime),
        effectiveFrom: row.effectiveFrom,
        effectiveTo: row.effectiveTo,
      })),
      { from, to, timeZone },
    ).map((occurrence) => ({ ...occurrence, isPreferred: false, isDefault: false }));
  }

  private async blockingIntervals(
    userId: string,
    startsAt: Date,
    endsAt: Date,
    excludePlacementId: string,
  ): Promise<Interval[]> {
    const preferences = await this.preferences(userId);
    const from = addLocalDays(localDateOf(startsAt, preferences.timezone), -1);
    const to = addLocalDays(localDateOf(endsAt, preferences.timezone), 1);
    const [fixed, events, taskBlocks, placements] = await Promise.all([
      this.expandFixed(userId, preferences.timezone, from, to),
      this.repository.listBusyEvents(userId, startsAt, endsAt),
      this.repository.listPlannedTaskBlocks(userId, startsAt, endsAt),
      this.repository.listPlacementsBetween(
        userId,
        addLocalDays(localDateOf(startsAt, preferences.timezone), -7),
        addLocalDays(localDateOf(endsAt, preferences.timezone), 7),
      ),
    ]);
    return [
      ...fixed,
      ...events
        .map((event) => ({ startsAt: event.startsAt, endsAt: event.endsAt ?? event.startsAt }))
        .filter((interval) => interval.endsAt > interval.startsAt),
      ...taskBlocks.map((block) => ({ startsAt: block.startsAt, endsAt: block.endsAt })),
      ...placements.flatMap((row) =>
        row.id !== excludePlacementId && row.startsAt && row.endsAt
          ? [{ startsAt: row.startsAt, endsAt: row.endsAt }]
          : [],
      ),
    ];
  }

  private placementConflict(
    row: FlexiblePlacementRow,
    block: { durationMinutes: number },
    busy: readonly Interval[],
    placements: readonly FlexiblePlacementRow[],
  ): boolean {
    if (row.placedBy !== 'USER') return false;
    if (!row.startsAt || !row.endsAt) return false;
    if (row.endsAt.getTime() - row.startsAt.getTime() !== block.durationMinutes * 60_000) {
      return true;
    }
    const others = placements.flatMap((other) =>
      other.id !== row.id && other.startsAt && other.endsAt
        ? [{ startsAt: other.startsAt, endsAt: other.endsAt }]
        : [],
    );
    const candidate = { startsAt: row.startsAt, endsAt: row.endsAt };
    return busy.some((item) => overlaps(item, candidate)) || hasSlotConflict(candidate, others);
  }

  /** Emit the affected current+next week range and queue placement (FR-CAL-05/08). */
  private async changed(userId: string, reason: CalendarUpdateReason): Promise<void> {
    const preferences = await this.preferences(userId);
    const [currentWeek, nextWeek] = planningWeekStarts(
      localToday(this.clock.now(), preferences.timezone),
      preferences.weekStartsOn,
    );
    this.realtime.toUser(userId, 'calendar:updated', {
      from: currentWeek,
      to: addLocalDays(nextWeek, 6),
      reason,
    });
    await this.schedule.schedule(userId);
  }

  private async changedForBlock(
    userId: string,
    startsAt: Date,
    endsAt: Date,
    reason: CalendarUpdateReason,
  ): Promise<void> {
    const preferences = await this.preferences(userId);
    this.realtime.toUser(userId, 'calendar:updated', {
      from: localDateOf(startsAt, preferences.timezone),
      to: localDateOf(endsAt, preferences.timezone),
      reason,
    });
    await this.schedule.schedule(userId);
  }

  private async changedForEvent(userId: string, startsAt: Date, endsAt: Date): Promise<void> {
    const preferences = await this.preferences(userId);
    this.realtime.toUser(userId, 'calendar:updated', {
      from: localDateOf(startsAt, preferences.timezone),
      to: localDateOf(endsAt, preferences.timezone),
      reason: 'INPUT_CHANGED',
    });
    await this.schedule.schedule(userId);
  }
}

/** Split free intervals so the preferred parts carry `isPreferred: true`. */
function splitByPreference(
  free: readonly Interval[],
  preferredFree: readonly Interval[],
): { startsAt: Date; endsAt: Date; isPreferred: boolean }[] {
  const result: { startsAt: Date; endsAt: Date; isPreferred: boolean }[] = [];
  for (const interval of free) {
    const preferred = intersectIntervals([interval], preferredFree);
    const plain = subtractIntervals([interval], preferredFree);
    for (const item of preferred) result.push({ ...item, isPreferred: true });
    for (const item of plain) result.push({ ...item, isPreferred: false });
  }
  return result.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
}
