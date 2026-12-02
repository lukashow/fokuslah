import { Injectable } from '@nestjs/common';
import {
  ANALYTICS_INSIGHTS_MONITORED_WINDOW_DAYS,
  computeAnalyticsInsights,
  computeSessionMetrics,
  getElapsedPeriodFraction,
  getPeriodBounds,
  hourHighlights,
  median,
  monitoredShare,
  productivityPercent,
  type AnalyticsHourBucket,
} from '@fokuslah/shared';
import type {
  AnalyticsComparison,
  AnalyticsComparisonQuery,
  AnalyticsDistractions,
  AnalyticsHourBucket as AnalyticsHourBucketResponse,
  AnalyticsHours,
  AnalyticsInsight,
  AnalyticsSchedule,
  AnalyticsInsights,
  AnalyticsOverview,
  AnalyticsOverviewQuery,
  AnalyticsRangeQuery,
  AnalyticsTasks,
  AnalyticsTrend,
  AnalyticsTrendsQuery,
} from '@fokuslah/schemas';
import { AppException } from '../../common/errors/app.exception';
import { Clock } from '../../common/clock/clock';
import { localDateIn } from '../users/users.rules';
import { toSessionDistractions, toTimeline } from '../../common/session-timeline';
import { AnalyticsRepository, type DailyStatRow, type TaskStatRow } from './analytics.repository';
import {
  addDays,
  eachDate,
  eachWeekStart,
  isAnalyticsRangeTooLarge,
  previousPeriodBounds,
} from './analytics.rules';

interface Totals {
  focusSeconds: number;
  productiveSeconds: number;
  violationSeconds: number;
  violationCount: number;
  monitoredFocusSeconds: number;
  monitoredProductiveSeconds: number;
  sessionsCompleted: number;
  sessionsAborted: number;
}

interface AggregatedTask {
  taskId: string;
  title: string;
  status: TaskStatRow['status'];
  estimatedMinutes: number | null;
  focusSeconds: number;
  productiveSeconds: number;
}

const emptyTotals = (): Totals => ({
  focusSeconds: 0,
  productiveSeconds: 0,
  violationSeconds: 0,
  violationCount: 0,
  monitoredFocusSeconds: 0,
  monitoredProductiveSeconds: 0,
  sessionsCompleted: 0,
  sessionsAborted: 0,
});

function sumDaily(rows: readonly DailyStatRow[]): Totals {
  return rows.reduce<Totals>((total, row) => {
    total.focusSeconds += row.focusSeconds;
    total.productiveSeconds += row.productiveSeconds;
    total.violationSeconds += row.violationSeconds;
    total.violationCount += row.violationCount;
    total.monitoredFocusSeconds += row.monitoredFocusSeconds;
    total.monitoredProductiveSeconds += row.monitoredProductiveSeconds;
    total.sessionsCompleted += row.sessionsCompleted;
    total.sessionsAborted += row.sessionsAborted;
    return total;
  }, emptyTotals());
}

@Injectable()
export class AnalyticsService {
  constructor(
    private readonly repository: AnalyticsRepository,
    private readonly clock: Clock,
  ) {}

  async overview(userId: string, query: AnalyticsOverviewQuery): Promise<AnalyticsOverview> {
    const preferences = await this.requirePreferences(userId);
    const now = this.clock.now();
    const date = query.date ?? localDateIn(preferences.timezone, now);
    const period = query.period;
    const bounds = getPeriodBounds(period, date, preferences.weekStartsOn);
    const [rows, goals, active] = await Promise.all([
      this.repository.dailyRows(userId, bounds.startDate, bounds.endDate),
      this.repository.goals(userId),
      this.repository.activeSession(userId),
    ]);
    const totals = sumDaily(rows);
    const target = goals.find((goal) => goal.period === period)?.targetMinutes ?? null;
    const targetSeconds = target === null ? null : target * 60;

    let live: AnalyticsOverview['live'] = null;
    if (active && active.localDate >= bounds.startDate && active.localDate <= bounds.endDate) {
      const [events, distractions] = await Promise.all([
        this.repository.eventsOf(active.id),
        this.repository.distractionsOf(active.id),
      ]);
      const metrics = computeSessionMetrics(
        toTimeline(events, active.timerConfig, active.startedAt),
        toSessionDistractions(distractions, active.startedAt),
        Math.max(0, Math.floor((now.getTime() - active.startedAt.getTime()) / 1000)),
        active.timerConfig.plannedCycles * active.timerConfig.focusMinutes * 60,
      );
      live = {
        sessionId: active.id,
        productiveSeconds: metrics.productiveSeconds,
        focusSeconds: metrics.focusSeconds,
      };
    }

    const fraction = getElapsedPeriodFraction(period, bounds, now, preferences.timezone);
    // BR-GOAL-01: the active session contributes to the displayed progress too.
    const effectiveProductive = totals.productiveSeconds + (live?.productiveSeconds ?? 0);
    const completionPercent =
      targetSeconds === null || targetSeconds === 0
        ? null
        : Math.round((effectiveProductive / targetSeconds) * 1000) / 10;

    return {
      period,
      startDate: bounds.startDate,
      endDate: bounds.endDate,
      productiveSeconds: totals.productiveSeconds,
      focusSeconds: totals.focusSeconds,
      productivityPercent: productivityPercent(
        totals.monitoredProductiveSeconds,
        totals.monitoredFocusSeconds,
      ),
      monitoredShare: monitoredShare(totals.monitoredFocusSeconds, totals.focusSeconds),
      targetMinutes: target,
      completionPercent,
      completionPercentCapped: completionPercent === null ? null : Math.min(100, completionPercent),
      onTrack: targetSeconds === null ? null : effectiveProductive >= targetSeconds * fraction,
      live,
    };
  }

  async trends(userId: string, query: AnalyticsTrendsQuery): Promise<AnalyticsTrend> {
    this.assertRange(query);
    const preferences = await this.requirePreferences(userId);
    const [rows, goals] = await Promise.all([
      this.repository.dailyRows(userId, query.from, query.to),
      this.repository.goals(userId),
    ]);
    const byDate = new Map(rows.map((row) => [row.localDate, row]));
    const granularityGoal =
      goals.find((goal) => goal.period === (query.granularity === 'DAY' ? 'DAILY' : 'WEEKLY'))
        ?.targetMinutes ?? null;
    const points = [];
    if (query.granularity === 'DAY') {
      for (const date of eachDate(query.from, query.to)) {
        const row = byDate.get(date);
        points.push(point(date, row, granularityGoal));
      }
    } else {
      for (const weekStart of eachWeekStart(query.from, query.to, preferences.weekStartsOn)) {
        const bounds = getPeriodBounds('WEEKLY', weekStart, preferences.weekStartsOn);
        const weekRows = rows.filter(
          (row) =>
            row.localDate >= bounds.startDate &&
            row.localDate <= bounds.endDate &&
            row.localDate >= query.from &&
            row.localDate <= query.to,
        );
        const totals = sumDaily(weekRows);
        points.push({
          // FR-ANL-04: keep every point inside the requested from..to range.
          date: weekStart < query.from ? query.from : weekStart,
          productiveSeconds: totals.productiveSeconds,
          focusSeconds: totals.focusSeconds,
          productivityPercent: productivityPercent(
            totals.monitoredProductiveSeconds,
            totals.monitoredFocusSeconds,
          ),
          goalMinutes: granularityGoal,
        });
      }
    }
    const totals = sumDaily(rows);
    return {
      granularity: query.granularity,
      from: query.from,
      to: query.to,
      monitoredShare: monitoredShare(totals.monitoredFocusSeconds, totals.focusSeconds),
      points,
    };
  }

  async hours(userId: string, query: AnalyticsRangeQuery): Promise<AnalyticsHours> {
    this.assertRange(query);
    const rows = await this.repository.hourlyRows(userId, query.from, query.to);
    const buckets: AnalyticsHourBucket[] = Array.from({ length: 24 }, (_, hour) => ({
      hour,
      focusSeconds: 0,
      productiveSeconds: 0,
      violationSeconds: 0,
      monitoredFocusSeconds: 0,
      monitoredProductiveSeconds: 0,
    }));
    for (const row of rows) {
      const bucket = buckets[row.hour];
      if (!bucket) continue;
      bucket.focusSeconds += row.focusSeconds;
      bucket.productiveSeconds += row.productiveSeconds;
      bucket.violationSeconds += row.violationSeconds;
      bucket.monitoredFocusSeconds += row.monitoredFocusSeconds;
      bucket.monitoredProductiveSeconds += row.monitoredProductiveSeconds;
    }
    const highlights = hourHighlights(buckets);
    const totals = buckets.reduce(
      (total, bucket) => ({
        focusSeconds: total.focusSeconds + bucket.focusSeconds,
        monitoredFocusSeconds: total.monitoredFocusSeconds + bucket.monitoredFocusSeconds,
      }),
      { focusSeconds: 0, monitoredFocusSeconds: 0 },
    );
    return {
      from: query.from,
      to: query.to,
      monitoredShare: monitoredShare(totals.monitoredFocusSeconds, totals.focusSeconds),
      buckets: buckets.map<AnalyticsHourBucketResponse>((bucket) => ({
        hour: bucket.hour,
        focusSeconds: bucket.focusSeconds,
        productiveSeconds: bucket.productiveSeconds,
        productivityPercent: productivityPercent(
          bucket.monitoredProductiveSeconds,
          bucket.monitoredFocusSeconds,
        ),
        monitoredFocusSeconds: bucket.monitoredFocusSeconds,
        monitoredProductiveSeconds: bucket.monitoredProductiveSeconds,
      })),
      bestHour: highlights.bestHour,
      worstHour: highlights.worstHour,
    };
  }

  async distractions(userId: string, query: AnalyticsRangeQuery): Promise<AnalyticsDistractions> {
    this.assertRange(query);
    const [events, sessions] = await Promise.all([
      this.repository.violations(userId, query.from, query.to),
      this.repository.endedSessions(userId, query.from, query.to),
    ]);
    const violations = events.filter((event) => event.kind === 'VIOLATION');
    const intercepts = events.filter((event) => event.kind === 'INTERCEPT');

    const sourceMap = new Map<string, { count: number; seconds: number }>();
    const categoryMap = new Map<string, { count: number; seconds: number }>();
    for (const event of violations) {
      const seconds =
        event.endedAt === null
          ? 0
          : Math.max(0, Math.round((event.endedAt.getTime() - event.startedAt.getTime()) / 1000));
      const source = sourceMap.get(event.source) ?? { count: 0, seconds: 0 };
      source.count += 1;
      source.seconds += seconds;
      sourceMap.set(event.source, source);
      if (event.category) {
        const category = categoryMap.get(event.category) ?? { count: 0, seconds: 0 };
        category.count += 1;
        category.seconds += seconds;
        categoryMap.set(event.category, category);
      }
    }

    const targetMap = new Map<string, { count: number; intercepts: number }>();
    for (const event of [...violations, ...intercepts]) {
      if (!event.target) continue;
      const target = targetMap.get(event.target) ?? { count: 0, intercepts: 0 };
      target.count += 1;
      if (event.kind === 'INTERCEPT') target.intercepts += 1;
      targetMap.set(event.target, target);
    }

    let firstViolationSamples = 0;
    let firstViolationTotal = 0;
    let focusSeconds = 0;
    let violationCount = 0;
    for (const session of sessions) {
      const metrics = session.metrics;
      if (!metrics) continue;
      focusSeconds += metrics.focusSeconds;
      violationCount += metrics.violationCount;
      if (
        session.isMonitored &&
        metrics.violationCount > 0 &&
        metrics.timeToFirstViolationSeconds !== null
      ) {
        firstViolationSamples += 1;
        firstViolationTotal += metrics.timeToFirstViolationSeconds;
      }
    }

    return {
      from: query.from,
      to: query.to,
      totalViolations: violationCount,
      bySource: [...sourceMap.entries()]
        .map(([source, value]) => ({
          source: source as AnalyticsDistractions['bySource'][number]['source'],
          ...value,
        }))
        .sort((a, b) => b.count - a.count || a.source.localeCompare(b.source)),
      byCategory: [...categoryMap.entries()]
        .map(([category, value]) => ({
          category: category as AnalyticsDistractions['byCategory'][number]['category'],
          ...value,
        }))
        .sort((a, b) => b.count - a.count || a.category.localeCompare(b.category)),
      topTargets: [...targetMap.entries()]
        .map(([target, value]) => ({ target, ...value }))
        .sort((a, b) => b.count - a.count || a.target.localeCompare(b.target))
        .slice(0, 10),
      avgTimeToFirstViolationSeconds:
        firstViolationSamples === 0
          ? null
          : Math.round((firstViolationTotal / firstViolationSamples) * 10) / 10,
      violationsPerFocusHour:
        focusSeconds === 0 ? 0 : Math.round((violationCount / (focusSeconds / 3600)) * 100) / 100,
    };
  }

  async comparison(userId: string, query: AnalyticsComparisonQuery): Promise<AnalyticsComparison> {
    const preferences = await this.requirePreferences(userId);
    const now = this.clock.now();
    const date = query.date ?? localDateIn(preferences.timezone, now);
    const currentBounds = getPeriodBounds(query.period, date, preferences.weekStartsOn);
    const previousBounds = previousPeriodBounds(query.period, date, preferences.weekStartsOn);
    const [currentRows, previousRows] = await Promise.all([
      this.repository.dailyRows(userId, currentBounds.startDate, currentBounds.endDate),
      this.repository.dailyRows(userId, previousBounds.startDate, previousBounds.endDate),
    ]);
    const current = sumDaily(currentRows);
    const previous = sumDaily(previousRows);
    const currentPercent = productivityPercent(
      current.monitoredProductiveSeconds,
      current.monitoredFocusSeconds,
    );
    const previousPercent = productivityPercent(
      previous.monitoredProductiveSeconds,
      previous.monitoredFocusSeconds,
    );
    return {
      period: query.period,
      current: {
        startDate: currentBounds.startDate,
        endDate: currentBounds.endDate,
        productiveSeconds: current.productiveSeconds,
        focusSeconds: current.focusSeconds,
        productivityPercent: currentPercent,
      },
      previous: {
        startDate: previousBounds.startDate,
        endDate: previousBounds.endDate,
        productiveSeconds: previous.productiveSeconds,
        focusSeconds: previous.focusSeconds,
        productivityPercent: previousPercent,
      },
      productiveSecondsDelta: current.productiveSeconds - previous.productiveSeconds,
      // Without monitored focus on both sides a percentage-point delta is undefined.
      productivityPointsDelta:
        currentPercent === null || previousPercent === null
          ? null
          : Math.round((currentPercent - previousPercent) * 10) / 10,
    };
  }

  /** FR-ANL-11 / AC-ANL-09: DONE / passed blocks, excluding CANCELLED. */
  async schedule(userId: string, query: AnalyticsRangeQuery): Promise<AnalyticsSchedule> {
    this.assertRange(query);
    const now = this.clock.now();
    const rows = await this.repository.passedTaskBlocks(userId, query.from, query.to, now);
    const counted = rows.filter((row) => row.status !== 'CANCELLED');
    const done = counted.filter((row) => row.status === 'DONE');
    const missed = counted.filter((row) => row.status === 'MISSED');
    const percent = (doneCount: number, total: number) =>
      total === 0 ? null : Math.round((doneCount / total) * 100);
    const bySource = (source: 'USER' | 'AUTO') => {
      const sourceRows = counted.filter((row) => row.source === source);
      const sourceDone = sourceRows.filter((row) => row.status === 'DONE');
      return {
        total: sourceRows.length,
        done: sourceDone.length,
        adherencePercent: percent(sourceDone.length, sourceRows.length),
      };
    };
    return {
      from: query.from,
      to: query.to,
      totalPassed: counted.length,
      done: done.length,
      cancelled: rows.length - counted.length,
      adherencePercent: percent(done.length, counted.length),
      missedMinutes: Math.round(
        missed.reduce((sum, row) => sum + (row.endsAt.getTime() - row.startsAt.getTime()), 0) /
          60_000,
      ),
      bySource: { USER: bySource('USER'), AUTO: bySource('AUTO') },
    };
  }

  async insights(userId: string, query: AnalyticsRangeQuery): Promise<AnalyticsInsights> {
    this.assertRange(query);
    const preferences = await this.requirePreferences(userId);
    const [hours, distractions, sessions, taskStats] = await Promise.all([
      this.hours(userId, query),
      this.distractions(userId, query),
      this.repository.endedSessions(userId, query.from, query.to),
      this.taskAggregates(userId, query),
    ]);
    const previous = await this.previousRangeTotals(userId, query);
    const current = await this.currentRangeTotals(userId, query);
    const currentPercent = productivityPercent(
      current.monitoredProductiveSeconds,
      current.monitoredFocusSeconds,
    );
    const previousPercent = productivityPercent(
      previous.monitoredProductiveSeconds,
      previous.monitoredFocusSeconds,
    );
    const today = localDateIn(preferences.timezone, this.clock.now());
    const monitoredSessionsLast30Days = await this.repository.countMonitoredSessions(
      userId,
      addDays(today, -(ANALYTICS_INSIGHTS_MONITORED_WINDOW_DAYS - 1)),
      today,
    );

    const focusPhaseSeconds = sessions
      .map((session) => session.timerConfig.focusMinutes * 60)
      .filter((seconds) => seconds > 0);
    const avgFocusPhaseSeconds =
      focusPhaseSeconds.length === 0
        ? null
        : focusPhaseSeconds.reduce((sum, value) => sum + value, 0) / focusPhaseSeconds.length;

    const topSource = distractions.bySource[0] ?? null;
    const sessionsWithViolations = sessions.filter(
      (session) => (session.metrics?.violationCount ?? 0) > 0,
    ).length;

    return computeAnalyticsInsights({
      monitoredSessionsLast30Days,
      hours: {
        buckets: hours.buckets.map((bucket) => ({
          hour: bucket.hour,
          focusSeconds: bucket.focusSeconds,
          productiveSeconds: bucket.productiveSeconds,
          violationSeconds: bucket.focusSeconds - bucket.productiveSeconds,
          monitoredFocusSeconds: bucket.monitoredFocusSeconds,
          monitoredProductiveSeconds: bucket.monitoredProductiveSeconds,
        })),
        bestHour: hours.bestHour,
        worstHour: hours.worstHour,
      },
      distractions: {
        topSource: topSource
          ? { source: topSource.source, count: topSource.count, seconds: topSource.seconds }
          : null,
        sessionsWithViolations,
        avgTimeToFirstViolationSeconds: distractions.avgTimeToFirstViolationSeconds,
        topTargets: distractions.topTargets,
        violations: distractions.totalViolations,
      },
      comparison:
        currentPercent === null || previousPercent === null
          ? null
          : { productivityDeltaPoints: currentPercent - previousPercent },
      avgFocusPhaseSeconds,
      estimateAccuracy:
        taskStats.estimateAccuracy.medianRatio === null
          ? null
          : {
              sampleSize: taskStats.estimateAccuracy.sampleSize,
              medianRatio: taskStats.estimateAccuracy.medianRatio,
            },
    }) as AnalyticsInsight[];
  }

  async tasks(userId: string, query: AnalyticsRangeQuery): Promise<AnalyticsTasks> {
    this.assertRange(query);
    const aggregates = await this.taskAggregates(userId, query);
    return {
      from: query.from,
      to: query.to,
      tasks: aggregates.tasks.map((task) => ({
        taskId: task.taskId,
        title: task.title,
        focusSeconds: task.focusSeconds,
        productiveSeconds: task.productiveSeconds,
        estimatedMinutes: task.estimatedMinutes,
      })),
      // The planner model (P3) owns large tasks; CR-0009 defers the
      // large-task clause of AC-ANL-08 until that model exists.
      largeTasks: [],
      topTasks: aggregates.tasks
        .slice()
        .sort((a, b) => b.productiveSeconds - a.productiveSeconds)
        .slice(0, 10)
        .map((task) => ({
          taskId: task.taskId,
          title: task.title,
          focusSeconds: task.focusSeconds,
          productiveSeconds: task.productiveSeconds,
          estimatedMinutes: task.estimatedMinutes,
        })),
      estimateAccuracy: aggregates.estimateAccuracy,
    };
  }

  private async taskAggregates(
    userId: string,
    query: AnalyticsRangeQuery,
  ): Promise<{
    tasks: AggregatedTask[];
    estimateAccuracy: { sampleSize: number; medianRatio: number | null };
  }> {
    const rows = await this.repository.taskRows(userId, query.from, query.to);
    const byTask = new Map<string, AggregatedTask>();
    for (const row of rows) {
      const current = byTask.get(row.taskId) ?? {
        taskId: row.taskId,
        title: row.title,
        status: row.status,
        estimatedMinutes: row.estimatedMinutes,
        focusSeconds: 0,
        productiveSeconds: 0,
      };
      current.focusSeconds += row.focusSeconds;
      current.productiveSeconds += row.productiveSeconds;
      byTask.set(row.taskId, current);
    }
    const tasks = [...byTask.values()].sort((a, b) => b.productiveSeconds - a.productiveSeconds);
    const ratios = tasks
      .filter(
        (task) =>
          task.status === 'DONE' && task.estimatedMinutes !== null && task.estimatedMinutes > 0,
      )
      .map((task) => task.productiveSeconds / 60 / (task.estimatedMinutes ?? 1));
    return {
      tasks,
      estimateAccuracy: {
        sampleSize: ratios.length,
        medianRatio: median(ratios),
      },
    };
  }

  private async currentRangeTotals(userId: string, query: AnalyticsRangeQuery): Promise<Totals> {
    return sumDaily(await this.repository.dailyRows(userId, query.from, query.to));
  }

  private async previousRangeTotals(userId: string, query: AnalyticsRangeQuery): Promise<Totals> {
    const days = eachDate(query.from, query.to).length;
    const previousTo = addDays(query.from, -1);
    const previousFrom = addDays(previousTo, -(days - 1));
    return sumDaily(await this.repository.dailyRows(userId, previousFrom, previousTo));
  }

  private assertRange(query: AnalyticsRangeQuery): void {
    if (isAnalyticsRangeTooLarge(query.from, query.to)) {
      throw new AppException('ANALYTICS_RANGE_TOO_LARGE');
    }
  }

  private async requirePreferences(userId: string) {
    const preferences = await this.repository.preferences(userId);
    if (!preferences) throw new AppException('UNAUTHENTICATED');
    return preferences;
  }
}

function point(date: string, row: DailyStatRow | undefined, goalMinutes: number | null) {
  return {
    date,
    productiveSeconds: row?.productiveSeconds ?? 0,
    focusSeconds: row?.focusSeconds ?? 0,
    productivityPercent: row
      ? productivityPercent(row.monitoredProductiveSeconds, row.monitoredFocusSeconds)
      : null,
    goalMinutes,
  };
}
