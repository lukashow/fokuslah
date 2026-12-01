import { Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { computeSessionIntervals, splitIntervalByLocalHour } from '@fokuslah/shared';
import {
  AnalyticsRepository,
  type AnalyticsExecutor,
  type FocusSessionRow,
  type DailyTotals,
  type HourlyValue,
} from './analytics.repository';
import { toSessionDistractions, toTimeline } from '../../common/session-timeline';

interface HourAccumulator extends HourlyValue {
  monitoredViolationSeconds: number;
}

function emptyHours(): HourAccumulator[] {
  return Array.from({ length: 24 }, (_, hour) => ({
    hour,
    focusSeconds: 0,
    productiveSeconds: 0,
    violationSeconds: 0,
    monitoredFocusSeconds: 0,
    monitoredProductiveSeconds: 0,
    monitoredViolationSeconds: 0,
  }));
}

function emptyDaily(): DailyTotals {
  return {
    focusSeconds: 0,
    productiveSeconds: 0,
    violationSeconds: 0,
    violationCount: 0,
    monitoredFocusSeconds: 0,
    monitoredProductiveSeconds: 0,
    sessionsCompleted: 0,
    sessionsAborted: 0,
  };
}

/**
 * FR-ANL-02: idempotently rebuilds `daily_stats` and `hourly_stats` for one
 * local date. Time totals come from persisted metrics (AC-ANL-01); hour buckets
 * come from real focus/violation intervals so a 09:40–10:20 session splits
 * across hours 9 and 10 (AC-ANL-02).
 */
@Injectable()
export class AnalyticsStatsService {
  constructor(private readonly repository: AnalyticsRepository) {}

  /** Recompute in the caller's transaction (focus-session end / late flush). */
  async recompute(
    userId: string,
    localDate: string,
    now: Date,
    executor?: AnalyticsExecutor,
  ): Promise<void> {
    if (executor) {
      await this.compute(executor, userId, localDate, now);
      return;
    }
    await this.repository.transaction((tx) => this.compute(tx, userId, localDate, now));
  }

  private async compute(
    executor: AnalyticsExecutor,
    userId: string,
    localDate: string,
    now: Date,
  ): Promise<void> {
    // FR-ANL-02: serialize recomputes for the same user and date. A late flush
    // can race the end of another session; the transaction lock keeps the
    // read + delete/insert sequence atomic per (user, local date).
    await executor.execute(
      sql`select pg_advisory_xact_lock(hashtext(${`${userId}:${localDate}`}))`,
    );
    const preferences = await this.repository.preferences(userId);
    const timezone = preferences?.timezone ?? 'UTC';
    const sessions = await this.repository.sessionsForDate(executor, userId, localDate);
    const daily = emptyDaily();
    const hours = emptyHours();

    for (const session of sessions) {
      const metrics = session.metrics;
      if (!metrics) continue;
      daily.focusSeconds += metrics.focusSeconds;
      daily.productiveSeconds += metrics.productiveSeconds;
      daily.violationSeconds += metrics.violationSeconds;
      daily.violationCount += metrics.violationCount;
      if (session.status === 'COMPLETED') daily.sessionsCompleted += 1;
      if (session.status === 'ABORTED') daily.sessionsAborted += 1;
      if (session.isMonitored) {
        daily.monitoredFocusSeconds += metrics.focusSeconds;
        daily.monitoredProductiveSeconds += metrics.productiveSeconds;
      }

      const [events, distractions] = await Promise.all([
        this.repository.listEvents(executor, session.id),
        this.repository.listDistractions(executor, session.id),
      ]);
      // BR-DATA-03: metrics survive after event purge; hours need the log.
      if (events.length === 0) continue;
      const intervals = computeSessionIntervals(
        toTimeline(events, session.timerConfig, session.startedAt),
        toSessionDistractions(distractions, session.startedAt),
        this.endSeconds(session, now),
      );

      for (const interval of intervals.focus) {
        this.addInterval(hours, timezone, session, interval.start, interval.end, 'focus');
      }
      for (const interval of intervals.violations) {
        this.addInterval(hours, timezone, session, interval.start, interval.end, 'violation');
      }
    }

    const hourly = hours.map((bucket) => {
      const focusSeconds = Math.round(Math.max(0, bucket.focusSeconds));
      const violationSeconds = Math.min(
        focusSeconds,
        Math.round(Math.max(0, bucket.violationSeconds)),
      );
      const monitoredFocusSeconds = Math.min(
        focusSeconds,
        Math.round(Math.max(0, bucket.monitoredFocusSeconds)),
      );
      const monitoredViolation = Math.min(
        monitoredFocusSeconds,
        Math.round(Math.max(0, bucket.monitoredViolationSeconds)),
      );
      return {
        hour: bucket.hour,
        focusSeconds,
        violationSeconds,
        productiveSeconds: focusSeconds - violationSeconds,
        monitoredFocusSeconds,
        monitoredProductiveSeconds: monitoredFocusSeconds - monitoredViolation,
      };
    });

    await this.repository.replaceStats(executor, userId, localDate, daily, hourly, now);
  }

  private endSeconds(session: FocusSessionRow, now: Date): number {
    const end = session.endedAt ?? now;
    return Math.max(0, Math.floor((end.getTime() - session.startedAt.getTime()) / 1000));
  }

  private addInterval(
    hours: HourAccumulator[],
    timezone: string,
    session: FocusSessionRow,
    startSeconds: number,
    endSeconds: number,
    kind: 'focus' | 'violation',
  ): void {
    if (endSeconds <= startSeconds) return;
    const from = new Date(session.startedAt.getTime() + startSeconds * 1000);
    const to = new Date(session.startedAt.getTime() + endSeconds * 1000);
    for (const slice of splitIntervalByLocalHour(from, to, timezone)) {
      // A session belongs to the local date it started on (AC-ANL-04). Minutes a
      // session spills into the next local date stay on that session's date at
      // their local hour, so hourly sums always equal the daily totals.
      const bucket = hours[slice.hour];
      if (!bucket) continue;
      if (kind === 'focus') {
        bucket.focusSeconds += slice.seconds;
        if (session.isMonitored) bucket.monitoredFocusSeconds += slice.seconds;
      } else {
        bucket.violationSeconds += slice.seconds;
        if (session.isMonitored) bucket.monitoredViolationSeconds += slice.seconds;
      }
    }
  }
}
