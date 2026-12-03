# Feature: Productivity Analytics & Dashboard

| Phase | Domain keys | Depends on                    | Rules                             |
| ----- | ----------- | ----------------------------- | --------------------------------- |
| P1    | `analytics` | focus-sessions, users (goals) | BR-PRD-_, BR-GOAL-_, BR-GEN-03/04 |

## 1. Purpose

Show users their **actual** productivity (productive vs focus time), progress toward goals, trends, best/worst hours, distraction patterns, and actionable insights.

## 2. Scope

**In:** dashboard, session summary data (with focus-sessions), goal progress, daily/weekly/monthly reports, trends, hour-of-day analysis, distraction breakdown, period comparison, rules-based insights and suggestions.
**Out:** AI-generated insights (not in scope), team/room analytics (P4 leaderboards only), exporting charts.

## 3. User Flows

1. **Dashboard** (`/dashboard`): goal rings (daily/weekly/monthly with on-track badge), "Start focus session" CTA, active session banner, **Today's plan** (today's task blocks in time order with Start buttons and status; free focus time left today), today's sessions, last session mini-summary, countdown widget, tasks due today, today's habits with per-habit progress `n / target`, water total from `HydrationLog`, (P3) planning projects at risk, (P4) streak.
2. **Analytics** (`/analytics`): period switcher (Day / Week / Month + date navigation) → summary cards, trend chart (productive vs focus, goal line), productivity % line, best/worst hours heatmap (24 buckets), distraction breakdown (by source, by category, top domains/apps), comparison vs previous period, insights list.
3. **Session summary**: see focus-sessions; uses `GET /focus-sessions/:id/summary`.

## 4. Functional Requirements

| ID        | Requirement                                                                                                                                                                                                                                                                                                                                                        |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| FR-ANL-01 | All analytics read from `daily_stats`, `hourly_stats`, `focus_sessions.metrics`, and `distraction_events`; nothing is computed from raw events at request time except distraction breakdowns.                                                                                                                                                                      |
| FR-ANL-02 | `daily_stats` and `hourly_stats` for a `localDate` are recomputed idempotently (delete + insert in a transaction) whenever a session of that date ends or receives late distraction events.                                                                                                                                                                        |
| FR-ANL-03 | Overview returns, for the day/week/month containing `date`: `productiveSeconds`, `focusSeconds`, `productivityPercent`, `targetMinutes`, `completionPercent` (capped display at 100 but raw value returned), `onTrack` (BR-GOAL-03), plus `live` contribution of the active session (BR-GOAL-01).                                                                  |
| FR-ANL-04 | Trends return a continuous series (zero-filled) for `from..to` with granularity `DAY` or `WEEK`; each point: `productiveSeconds`, `focusSeconds`, `productivityPercent`, `goalMinutes` (current target, for the goal line). Max range 366 days.                                                                                                                    |
| FR-ANL-05 | Hours: 24 buckets over `from..to` with `focusSeconds`, `productiveSeconds`, `productivityPercent`; `bestHour` / `worstHour` are chosen among buckets with ≥ 60 min **monitored** focus (null if none), because FR-ANL-09 excludes unmonitored time from productivity %.                                                                                            |
| FR-ANL-06 | Distractions: by source (count, total seconds), by category, top 10 targets (domains/apps, includes intercepts count), `avgTimeToFirstViolationSeconds` (over monitored sessions with ≥ 1 violation), `violationsPerFocusHour`. P2: count an authorized host-confirmed PHONE_PICKUP in these existing aggregates per BR-MON-19, with no package target or new KPI. |
| FR-ANL-07 | Comparison: current vs previous equivalent period: deltas for productive time and productivity percentage points.                                                                                                                                                                                                                                                  |
| FR-ANL-08 | Insights (rules-based, deterministic): returned as `{ code, params, severity }`; rendered by i18n on the client. Require ≥ 3 ended monitored sessions in the last 30 days, else `[]`. Codes and conditions in §4.1.                                                                                                                                                |
| FR-ANL-09 | Unmonitored sessions are included in time totals but excluded from productivity % calculations in trends/hours (to avoid false 100%); the response indicates `monitoredShare`.                                                                                                                                                                                     |
| FR-ANL-10 | Task analytics: productive and focus time per task and per planning project (root-task subtree) over a range (from `focus_session_tasks`), top 10 tasks by productive time, estimate accuracy for completed tasks with estimates (`productive minutes ÷ estimatedMinutes`).                                                                                                                  |
| FR-ANL-11 | Schedule adherence over a range: task blocks `DONE` ÷ blocks whose end has passed (excluding `CANCELLED`), split by `USER`/`AUTO` source; missed minutes.                                                                                                                                                                                                          |

### 4.1 Insight Rules

| Code                              | Condition (over requested range)                              | Params                                              |
| --------------------------------- | ------------------------------------------------------------- | --------------------------------------------------- |
| `TOP_DISTRACTION_SOURCE`          | Any violations                                                | `source`, `count`, `seconds`                        |
| `AVG_TIME_TO_FIRST_DISTRACTION`   | ≥ 3 sessions with violations                                  | `seconds`                                           |
| `BEST_HOUR` / `WORST_HOUR`        | Hours result non-null                                         | `hour`                                              |
| `PRODUCTIVITY_TREND_UP` / `_DOWN` | \|Δ productivity\| ≥ 5 pp vs previous period                  | `deltaPoints`                                       |
| `SUGGEST_SHORTER_FOCUS`           | avg time-to-first-distraction < 50% of avg focus phase length | `suggestedFocusMinutes` (rounded down to 5, min 15) |
| `SUGGEST_PHONE_AWAY`              | `PHONE_IN_HAND` is top source                                 | —                                                   |
| `SUGGEST_BLOCK_SITE`              | a domain appears in top targets ≥ 3 times                     | `domain`                                            |
| `SUGGEST_SCHEDULE_BEST_HOUR`      | best hour exists and < 30% of focus time falls in it          | `hour`                                              |
| `SCHEDULE_ADHERENCE_LOW`          | ≥ 5 passed task blocks and adherence < 50%                    | `adherencePercent`                                  |
| `ESTIMATES_TOO_LOW`               | ≥ 5 completed tasks with estimates and median accuracy > 1.3  | `medianRatio`                                       |

Max 5 insights, ordered: trend, top source, suggestions.

## 5. Data

`DailyStat`, `HourlyStat`, `FocusSession.metrics`, `DistractionEvent`, `ProductivityGoal`, `GoalAchievement`.

## 6. API

| Method & path                 | Query                                         | Response                                                              |
| ----------------------------- | --------------------------------------------- | --------------------------------------------------------------------- |
| `GET /analytics/overview`     | `date` (YYYY-MM-DD, default today local)      | `AnalyticsOverviewSchema`                                             |
| `GET /analytics/trends`       | `from`, `to`, `granularity`                   | `AnalyticsTrendSchema`                                                |
| `GET /analytics/hours`        | `from`, `to`                                  | `AnalyticsHoursSchema`                                                |
| `GET /analytics/distractions` | `from`, `to`                                  | `AnalyticsDistractionsSchema`                                         |
| `GET /analytics/comparison`   | `period` (`DAILY`/`WEEKLY`/`MONTHLY`), `date` | `AnalyticsComparisonSchema`                                           |
| `GET /analytics/insights`     | `from`, `to`                                  | `Insight[]`                                                           |
| `GET /analytics/tasks`        | `from`, `to`                                  | `AnalyticsTasksSchema` (per task, per planning project, estimate accuracy)  |
| `GET /analytics/schedule`     | `from`, `to`                                  | `AnalyticsScheduleSchema` (adherence, missed minutes)                 |
| `GET /dashboard/today`        | —                                             | `TodayPlanSchema` (today's task blocks, free minutes left, due tasks) |

Errors: `VALIDATION_FAILED` (bad dates, `from > to`), `ANALYTICS_RANGE_TOO_LARGE`.

## 7. Realtime Events

None. Clients invalidate analytics queries on `session:ended` and `user:updated` (goals).

## 8. UI

Recharts components in `apps/web/features/analytics/components/` (`TrendChart`, `HoursHeatmap`, `DistractionBreakdown`, `GoalRing`). All charts: accessible table fallback (visually hidden), empty state ("Complete your first session to see analytics"), loading skeletons, locale-aware number/time formatting via `date-fns` locales (`en`, `ms`, `zhCN`).

## 9. Platform Notes

- Extension (P1): no popup or Options analytics display and no analytics read on open. The Focus launcher opens the web app for daily progress. Daily-lock calculations and web analytics are unchanged.
- Android P5: Overview, trends (week), hours, distractions using the same endpoints.

P2 phone-usage charts are a separate optional local view in [Android app](./android-app.md), not platform analytics. The API does not ingest app inventory, OS usage/rankings, raw sensors or pickup transitions for these reports. No change to the P1 insight rules.

## 10. Acceptance Criteria

| ID        | Criterion                                                                                                                                                                                            |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-ANL-01 | After ending sessions on two local dates, `daily_stats` totals equal the sum of their metrics.                                                                                                       |
| AC-ANL-02 | A session from 09:40 to 10:20 local (focus running throughout) adds 20 min to hour 9 and 20 min to hour 10.                                                                                          |
| AC-ANL-03 | Trends for a 7-day range with sessions on 2 days return 7 points with zeros elsewhere.                                                                                                               |
| AC-ANL-04 | For a user in `Asia/Kuala_Lumpur`, a session started 2026-11-30T16:30Z is attributed to 2026-12-01.                                                                                                  |
| AC-ANL-05 | Insights return `[]` with fewer than 3 monitored sessions.                                                                                                                                           |
| AC-ANL-06 | `from > to` returns 400; a 400-day range returns 400 `ANALYTICS_RANGE_TOO_LARGE`.                                                                                                                    |
| AC-ANL-07 | Overview `onTrack` follows BR-GOAL-03 for a controlled clock.                                                                                                                                        |
| AC-ANL-08 | After sessions attributing 30 and 20 productive minutes to task T, `GET /analytics/tasks` reports 50 for T. The same total is reported for its planning project once the planner model exists (P3, M9-02). |
| AC-ANL-09 | With 4 passed blocks of which 3 are `DONE` and 1 `CANCELLED`, adherence is 100%; with 1 `MISSED` instead, 75%.                                                                                       |

## 11. Test Requirements

Unit: stat recomputation (hour splitting, timezone attribution), insight rules. API e2e: AC-ANL-01…08 with fixed clock and seeded sessions; the AC-ANL-08 project assertion is added with the planner (M9-02). Playwright: dashboard renders goal rings after a completed short session.
