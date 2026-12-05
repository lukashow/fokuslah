import { Injectable } from '@nestjs/common';
import {
  HABIT_ACTIVE_MAX,
  HABIT_ACTIVE_WINDOW_DEFAULT,
  HABIT_CHECKIN_BACKFILL_DAYS,
  HABIT_DAILY_TARGET_MAX,
  HABIT_DAILY_TARGET_MIN,
  HABIT_INTERVAL_MINUTES_MAX,
  HABIT_INTERVAL_MINUTES_MIN,
  HABIT_REMINDER_TIMES_MAX,
  HABIT_STREAK_WINDOW_DAYS,
  HABIT_TIMES_PER_MONTH_MAX,
  HABIT_TIMES_PER_MONTH_MIN,
  HABIT_TIMES_PER_WEEK_MAX,
  HABIT_TIMES_PER_WEEK_MIN,
  addLocalDateDays,
  computeHabitStreak,
  parseHhMm,
  type HabitFrequency,
  type HabitScheduleMode,
  type Weekday,
} from '@fokuslah/shared';
import type {
  CreateHabitCheckInInput,
  CreateHabitInput,
  HabitCheckIn,
  HabitCheckInQuery,
  HabitListQuery,
  HabitWithStats,
  UpdateHabitInput,
} from '@fokuslah/schemas';
import { AppException } from '../../common/errors/app.exception';
import { Clock } from '../../common/clock/clock';
import { localDateIn } from '../users/users.rules';
import { HabitsRepository, type HabitCheckInRow, type HabitRow } from './habits.repository';

const HH_MM = /^([01]\d|2[0-3]):[0-5]\d$/;

function isUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === '23505';
}

interface NormalizedSchedule {
  frequency: HabitFrequency;
  timesPerWeek: number | null;
  timesPerMonth: number | null;
  scheduleMode: HabitScheduleMode;
  reminderTimes: string[];
  intervalMinutes: number | null;
  activeFrom: string | null;
  activeTo: string | null;
  dailyTarget: number;
  remindersEnabled: boolean;
  hydrationAmountMl: number | null;
}

@Injectable()
export class HabitsService {
  constructor(
    private readonly repository: HabitsRepository,
    private readonly clock: Clock,
  ) {}

  async list(userId: string, query: HabitListQuery): Promise<HabitWithStats[]> {
    const settings = await this.settings(userId);
    const rows = await this.repository.list(userId, query.includeArchived === 'true');
    const checkIns = await this.repository.allCheckIns(
      userId,
      rows.map((row) => row.id),
    );
    return rows.map((row) =>
      this.withStats(row, checkIns, settings.timezone, settings.weekStartsOn),
    );
  }

  async create(userId: string, input: CreateHabitInput): Promise<HabitWithStats> {
    if ((await this.repository.countActive(userId)) >= HABIT_ACTIVE_MAX) {
      throw new AppException('HABIT_LIMIT');
    }
    const { name, icon, description, ...schedule } = input;
    const normalized = this.normalize(schedule);
    const row = await this.repository.create(userId, {
      ...normalized,
      name,
      icon,
      description: description ?? '',
    });
    const settings = await this.settings(userId);
    return this.withStats(row, [], settings.timezone, settings.weekStartsOn);
  }

  async update(userId: string, id: string, patch: UpdateHabitInput): Promise<HabitWithStats> {
    const current = await this.requireHabit(userId, id);
    const { archived, description, ...fields } = patch;
    if (archived === false && current.archivedAt) {
      if ((await this.repository.countActive(userId)) >= HABIT_ACTIVE_MAX) {
        throw new AppException('HABIT_LIMIT');
      }
    }
    const merged = this.normalize({ ...this.toHabitInput(current), ...fields });
    const row = await this.repository.update(userId, id, {
      ...merged,
      ...(description === undefined ? {} : { description }),
      ...(archived === undefined ? {} : { archivedAt: archived ? this.clock.now() : null }),
    });
    if (!row) throw new AppException('HABIT_NOT_FOUND');
    return this.statsFor(userId, row);
  }

  async remove(userId: string, id: string): Promise<void> {
    await this.requireHabit(userId, id);
    if (!(await this.repository.delete(userId, id))) throw new AppException('HABIT_NOT_FOUND');
  }

  async addCheckIn(
    userId: string,
    id: string,
    input: CreateHabitCheckInInput,
  ): Promise<HabitWithStats> {
    const habit = await this.requireHabit(userId, id);
    const settings = await this.settings(userId);
    const today = localDateIn(settings.timezone, this.clock.now());
    const localDate = input.localDate ?? today;
    this.assertCheckInDate(today, localDate);

    if (input.clientRequestId) {
      const existing = await this.repository.findByClientRequest(userId, id, input.clientRequestId);
      if (existing)
        return this.withStats(
          habit,
          await this.checkInsFor(userId, id),
          settings.timezone,
          settings.weekStartsOn,
        );
    }

    let sequence = await this.repository.nextSequence(userId, id, localDate);
    try {
      await this.repository.insertCheckIn(
        userId,
        id,
        localDate,
        sequence,
        this.clock.now(),
        input.clientRequestId ?? null,
        habit.hydrationAmountMl,
      );
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      // A concurrent append/retry took this sequence; replay idempotently or
      // allocate the next free occurrence once.
      if (input.clientRequestId) {
        const existing = await this.repository.findByClientRequest(
          userId,
          id,
          input.clientRequestId,
        );
        if (existing) return this.statsFor(userId, habit);
      }
      sequence = await this.repository.nextSequence(userId, id, localDate);
      await this.repository.insertCheckIn(
        userId,
        id,
        localDate,
        sequence,
        this.clock.now(),
        input.clientRequestId ?? null,
        habit.hydrationAmountMl,
      );
    }
    return this.statsFor(userId, habit);
  }

  async removeCheckIn(userId: string, id: string, localDate: string): Promise<HabitWithStats> {
    const habit = await this.requireHabit(userId, id);
    const settings = await this.settings(userId);
    const today = localDateIn(settings.timezone, this.clock.now());
    this.assertCheckInDate(today, localDate);
    const latest = await this.repository.latestForDate(userId, id, localDate);
    if (!latest) throw new AppException('HABIT_CHECKIN_NOT_FOUND');
    await this.repository.deleteCheckIn(userId, latest.id);
    return this.statsFor(userId, habit);
  }

  async listCheckIns(
    userId: string,
    id: string,
    query: HabitCheckInQuery,
  ): Promise<HabitCheckIn[]> {
    await this.requireHabit(userId, id);
    if (query.from > query.to) throw new AppException('VALIDATION_FAILED');
    const rows = await this.repository.checkInsInRange(userId, id, query.from, query.to);
    return rows.map((row) => this.toCheckIn(row));
  }

  private async statsFor(userId: string, habit: HabitRow): Promise<HabitWithStats> {
    const settings = await this.settings(userId);
    return this.withStats(
      habit,
      await this.checkInsFor(userId, habit.id),
      settings.timezone,
      settings.weekStartsOn,
    );
  }

  private checkInsFor(userId: string, habitId: string): Promise<HabitCheckInRow[]> {
    return this.repository.allCheckIns(userId, [habitId]);
  }

  private async settings(userId: string): Promise<{ timezone: string; weekStartsOn: Weekday }> {
    const settings = await this.repository.userSettings(userId);
    return {
      timezone: settings?.timezone ?? 'UTC',
      weekStartsOn: settings?.weekStartsOn ?? 'MONDAY',
    };
  }

  private async requireHabit(userId: string, id: string): Promise<HabitRow> {
    const row = await this.repository.findById(userId, id);
    if (!row) throw new AppException('HABIT_NOT_FOUND');
    return row;
  }

  private assertCheckInDate(today: string, localDate: string): void {
    const oldest = addLocalDateDays(today, -HABIT_CHECKIN_BACKFILL_DAYS);
    if (localDate > today || localDate < oldest) {
      throw new AppException('HABIT_CHECKIN_DATE_INVALID');
    }
  }

  private normalize(input: Partial<NormalizedSchedule>): NormalizedSchedule {
    const frequency = input.frequency ?? 'DAILY';
    const scheduleMode = input.scheduleMode ?? 'TIME_OF_DAY';
    const dailyTarget = input.dailyTarget ?? 1;
    if (input.hydrationAmountMl != null && frequency !== 'DAILY') {
      throw new AppException('VALIDATION_FAILED');
    }
    if (dailyTarget < HABIT_DAILY_TARGET_MIN || dailyTarget > HABIT_DAILY_TARGET_MAX) {
      throw new AppException('VALIDATION_FAILED');
    }

    const reminderTimes = [...(input.reminderTimes ?? [])];
    if (
      reminderTimes.length > HABIT_REMINDER_TIMES_MAX ||
      reminderTimes.some((value) => !HH_MM.test(value) || parseHhMm(value) === null)
    ) {
      throw new AppException('VALIDATION_FAILED');
    }

    let timesPerWeek = input.timesPerWeek ?? null;
    let timesPerMonth = input.timesPerMonth ?? null;
    if (frequency === 'DAILY') {
      timesPerWeek = null;
      timesPerMonth = null;
    } else if (frequency === 'WEEKLY') {
      if (
        timesPerWeek === null ||
        timesPerWeek < HABIT_TIMES_PER_WEEK_MIN ||
        timesPerWeek > HABIT_TIMES_PER_WEEK_MAX ||
        timesPerMonth !== null
      ) {
        throw new AppException('VALIDATION_FAILED');
      }
    } else if (
      timesPerMonth === null ||
      timesPerMonth < HABIT_TIMES_PER_MONTH_MIN ||
      timesPerMonth > HABIT_TIMES_PER_MONTH_MAX ||
      timesPerWeek !== null
    ) {
      throw new AppException('VALIDATION_FAILED');
    }

    if (frequency !== 'DAILY') {
      if (scheduleMode !== 'TIME_OF_DAY' || reminderTimes.length > 0) {
        throw new AppException('VALIDATION_FAILED');
      }
      return {
        frequency,
        timesPerWeek,
        timesPerMonth,
        scheduleMode: 'TIME_OF_DAY',
        reminderTimes: [],
        intervalMinutes: null,
        activeFrom: null,
        activeTo: null,
        dailyTarget,
        remindersEnabled: false,
        hydrationAmountMl: input.hydrationAmountMl ?? null,
      };
    }

    if (scheduleMode === 'INTERVAL') {
      const intervalMinutes = input.intervalMinutes;
      const activeFrom = input.activeFrom ?? HABIT_ACTIVE_WINDOW_DEFAULT.activeFrom;
      const activeTo = input.activeTo ?? HABIT_ACTIVE_WINDOW_DEFAULT.activeTo;
      if (
        intervalMinutes === null ||
        intervalMinutes === undefined ||
        intervalMinutes < HABIT_INTERVAL_MINUTES_MIN ||
        intervalMinutes > HABIT_INTERVAL_MINUTES_MAX ||
        !HH_MM.test(activeFrom) ||
        !HH_MM.test(activeTo) ||
        activeFrom >= activeTo ||
        reminderTimes.length > 0
      ) {
        throw new AppException('VALIDATION_FAILED');
      }
      return {
        frequency,
        timesPerWeek,
        timesPerMonth,
        scheduleMode,
        reminderTimes: [],
        intervalMinutes,
        activeFrom,
        activeTo,
        dailyTarget,
        remindersEnabled: input.remindersEnabled ?? true,
        hydrationAmountMl: input.hydrationAmountMl ?? null,
      };
    }

    const remindersEnabled = input.remindersEnabled ?? true;
    if (input.intervalMinutes != null || input.activeFrom != null || input.activeTo != null) {
      throw new AppException('VALIDATION_FAILED');
    }
    if (remindersEnabled && reminderTimes.length === 0) {
      throw new AppException('VALIDATION_FAILED');
    }
    return {
      frequency,
      timesPerWeek,
      timesPerMonth,
      scheduleMode,
      reminderTimes,
      intervalMinutes: null,
      activeFrom: null,
      activeTo: null,
      dailyTarget,
      remindersEnabled,
      hydrationAmountMl: input.hydrationAmountMl ?? null,
    };
  }

  private withStats(
    row: HabitRow,
    checkIns: HabitCheckInRow[],
    timezone: string,
    weekStartsOn: Weekday,
  ): HabitWithStats {
    const today = localDateIn(timezone, this.clock.now());
    const rows = checkIns.filter((checkIn) => checkIn.habitId === row.id);
    const counts = new Map<string, number>();
    for (const checkIn of rows) {
      counts.set(checkIn.localDate, (counts.get(checkIn.localDate) ?? 0) + 1);
    }
    const dateStrings = rows.map((checkIn) => checkIn.localDate);
    const { currentStreak, longestStreak } = computeHabitStreak({
      frequency: row.frequency,
      timesPerWeek: row.timesPerWeek,
      timesPerMonth: row.timesPerMonth,
      dailyTarget: row.dailyTarget,
      checkInDates: dateStrings,
      today,
      weekStartsOn,
    });
    const recentFrom = addLocalDateDays(today, -(HABIT_STREAK_WINDOW_DAYS - 1));
    const recentCheckIns = [...counts.entries()]
      .filter(([date]) => date >= recentFrom && date <= today)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([localDate, countValue]) => ({ localDate, count: countValue }));
    const todayCount = counts.get(today) ?? 0;
    return {
      ...this.toHabit(row),
      currentStreak,
      longestStreak,
      today: {
        localDate: today,
        count: todayCount,
        target: row.dailyTarget,
        met: todayCount >= row.dailyTarget,
      },
      recentCheckIns,
    };
  }

  private toHabit(
    row: HabitRow,
  ): Omit<HabitWithStats, 'currentStreak' | 'longestStreak' | 'today' | 'recentCheckIns'> {
    return {
      id: row.id,
      name: row.name,
      description: row.description,
      icon: row.icon,
      frequency: row.frequency,
      timesPerWeek: row.timesPerWeek,
      timesPerMonth: row.timesPerMonth,
      scheduleMode: row.scheduleMode,
      reminderTimes: row.reminderTimes,
      intervalMinutes: row.intervalMinutes,
      activeFrom: row.activeFrom,
      activeTo: row.activeTo,
      dailyTarget: row.dailyTarget,
      remindersEnabled: row.remindersEnabled,
      hydrationAmountMl: row.hydrationAmountMl,
      archivedAt: row.archivedAt,
      createdAt: row.createdAt,
    } as unknown as Omit<
      HabitWithStats,
      'currentStreak' | 'longestStreak' | 'today' | 'recentCheckIns'
    >;
  }

  private toHabitInput(row: HabitRow): Partial<NormalizedSchedule> {
    return {
      frequency: row.frequency,
      timesPerWeek: row.timesPerWeek,
      timesPerMonth: row.timesPerMonth,
      scheduleMode: row.scheduleMode,
      reminderTimes: row.reminderTimes,
      intervalMinutes: row.intervalMinutes,
      activeFrom: row.activeFrom,
      activeTo: row.activeTo,
      dailyTarget: row.dailyTarget,
      remindersEnabled: row.remindersEnabled,
      hydrationAmountMl: row.hydrationAmountMl,
    };
  }

  private toCheckIn(row: HabitCheckInRow): HabitCheckIn {
    return {
      id: row.id,
      habitId: row.habitId,
      localDate: row.localDate,
      sequence: row.sequence,
      loggedAt: row.loggedAt,
      clientRequestId: row.clientRequestId,
    } as unknown as HabitCheckIn;
  }
}
