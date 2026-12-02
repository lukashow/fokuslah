# CR-0001: Habit schedules, streak wall, and in-session habits

| Field                         | Value                                                     |
| ----------------------------- | --------------------------------------------------------- |
| Status                        | APPLIED                                                   |
| Requested by                  | Requester (chat)                                          |
| Date                          | 2026-11-30                                                |
| Phase                         | P1                                                        |
| Type                          | NEW_FEATURE · CHANGE_BEHAVIOR                             |
| Breaking for implemented code | no (no product code implemented; scaffold is placeholder) |

## 1. Request (verbatim)

> Habit tracker, will now be having a new separate UI tab that allows user to set certain habits, choose their preferred time (like exercising every 7am morning), or a certain interval until reaching set limit (like drink water for every 30 minutes, limit 10 times per day). Also, it needs to show the "github-stats" like wall to show user streak. In the study session view, if a habit tracker is valid during a productivity session, it will also be shown (for example, water reminder will be shown, but morning workout won't be shown)

## 2. Interpretation

- The Habit Tracker becomes a first-class tab (`/habits`) in the authenticated app shell, not only a 7-day grid on the dashboard.
- A `Habit` gains a **schedule mode**: `TIME_OF_DAY` (1–3 reminder times per day, e.g. exercise at 07:00) or `INTERVAL` (every 15–180 minutes inside an active window until the daily target is reached, e.g. water every 30 minutes, target 10).
- Every habit has a **daily target** (1–30). Check-ins become **count-based**: a local day can hold several check-ins (up to the number the user logs; the target is a goal, not a cap), and the day counts as met when the check-in count is at least the target.
- The `/habits` page shows a **GitHub-contribution-style heatmap** ("streak wall"): per-habit 12-month calendar with intensity by check-ins relative to the daily target, plus a compact all-habits overview.
- The active focus-session view shows a **Habits section** with only the habits that are **due** during the session: interval habits inside their active window with an unmet target, fixed-time habits whose reminder time falls inside the current phase. A 07:00 workout is therefore hidden in a 14:00 session; a 09:00–22:00 water habit is shown.
- Reminders stay **client-side and local-only** (same policy as today's hydration reminder): in-app toast + soft sound, OS notification if the tab is hidden, never over the confirmed-violation overlay, no new notification type, no server push.
- The existing **hydration** tool is folded into this engine: hydration becomes a seeded water habit (interval 45 min, 09:00–22:00, target 10, 250 ml per check-in) whose check-ins also write `HydrationLog` rows, so dashboard water totals survive. The separate hydration reminder settings and timers are deprecated.
- `WEEKLY` habits (X days per week) keep working for streaks but carry **no timed reminders**; reminders require `frequency = DAILY`.

## 3. Decisions

| #   | Question                            | Decision                                                                                                                                                                         | Decided by                      |
| --- | ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| 1   | Phase / milestone                   | Stay in P1; expand M6-01 (habits) and narrow M6-02 (hydration)                                                                                                                   | user (recommended option)       |
| 2   | Schedule model                      | Two modes, `HabitScheduleMode` = `TIME_OF_DAY` \| `INTERVAL`; `frequency` (`DAILY`/`WEEKLY` + `timesPerWeek`) stays orthogonal; `INTERVAL` only with `DAILY`                     | user (recommended option)       |
| 3   | Multiple check-ins per day          | `HabitCheckIn` rows gain `sequence` (1…n) and `loggedAt`; unique (`habitId`, `localDate`, `sequence`); day met when count ≥ `dailyTarget`                                        | user (recommended option)       |
| 4   | Hydration overlap                   | One reminder engine: habits own all reminders; seeded water habit writes `HydrationLog`; separate hydration reminder settings/FR-TLS-13/15 deprecated; hydration logging kept    | user (recommended option)       |
| 5   | In-session visibility               | Automatic by schedule (BR-TLS-11); no per-habit or per-session picker                                                                                                            | user (recommended option)       |
| 6   | Reminder delivery                   | Client-side, local-only, leader tab coordinates; same policy as hydration; no new notification type                                                                              | user (recommended option)       |
| 7   | Streak wall                         | Per-habit 12-month heatmap + all-habits overview on `/habits`; stats endpoint extended with a check-in range query                                                               | user (recommended option)       |
| 8   | "Limit 10 times/day"                | Target range 1–30; the target is a goal, **not** a cap on check-ins; 30 is the maximum configurable target                                                                       | user                            |
| 9   | Backfill                            | BR-TLS-08 unchanged: today and the previous 7 days editable, future dates rejected                                                                                               | user (recommended option)       |
| 10  | Reminder times per fixed-time habit | 1–3 `HH:mm` values per day                                                                                                                                                       | user (recommended option)       |
| 11  | Habit cadence                       | `frequency` gains `MONTHLY` with `timesPerMonth` (1–31); streak = consecutive months with ≥ the target, the incomplete current month does not break it (user request 2026-12-02) | user                            |
| 11a | WEEKLY habits                       | No timed reminders; weekly habits stay streak-only and appear in the list with a "days left this week" counter                                                                   | user (recommended option)       |
| 12  | Interval active window              | `activeFrom < activeTo`, same local day (no cross-midnight windows); default 09:00–22:00                                                                                         | agent (documented in FR-TLS-21) |
| 13  | Check-in API shape                  | Append/remove per occurrence (`POST` … `/check-ins`, `DELETE` … `/check-ins/:date`); history via `GET … /check-ins?from&to`; optional `clientRequestId` for retry safety         | agent (documented in §C)        |

## 4. Impact Analysis

### 4.1 Documentation edits (in apply order)

| #   | File & section                                             | Edit                                                                                                                                                                                                                                                                                                     | New/changed IDs                                                                     |
| --- | ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| 1   | `docs/product/scope.md` §2 "Productivity Utilities"        | Rewrite the **Habit Tracker** bullet (schedules, daily targets, streak wall, in-session display); rewrite the **Hydration Reminder** bullet (water is a preset habit; amounts still tracked); add a bullet to §3 "Pomodoro Focus Sessions" for due habits in the session view                            | —                                                                                   |
| 2   | `docs/business/glossary.md` §4 "Productivity Tools"        | Update `Habit`, `HabitCheckIn`, `Habit Streak`, `Hydration Reminder`; add `HabitScheduleMode`, `Habit Heatmap`, `Due Habit`                                                                                                                                                                              | glossary terms                                                                      |
| 3   | `docs/business/domain-model.md` §2.2, §5.3–5.5             | `UserPreferences`: remove the `hydration` object; `Habit`: add `scheduleMode`, `reminderTimes`, `intervalMinutes`, `activeFrom`, `activeTo`, `dailyTarget`, `remindersEnabled`, `hydrationAmountMl`; `HabitCheckIn`: add `sequence`, `loggedAt`, `clientRequestId`; `HydrationLog`: add `habitCheckInId` | —                                                                                   |
| 4   | `docs/business/feature-rules.md` §7                        | Rewrite BR-TLS-04 (streak with daily target), extend BR-TLS-08 (count-based), deprecate BR-TLS-05; add BR-TLS-09 (reminder scheduling), BR-TLS-10 (check-in counting), BR-TLS-11 (due-habit definition), BR-TLS-12 (reminder leader / one tab)                                                           | BR-TLS-04 (changed), BR-TLS-05 (deprecated), BR-TLS-09…12 (new)                     |
| 5   | `docs/business/feature-rules.md` §13                       | Add `HABIT_ACTIVE_MAX`, `HABIT_DAILY_TARGET_MIN/MAX`, `HABIT_REMINDER_TIMES_MAX`, `HABIT_INTERVAL_MINUTES_MIN/MAX/DEFAULT`, `HABIT_ACTIVE_WINDOW_DEFAULT`, `HABIT_CHECKIN_BACKFILL_DAYS`, `HABIT_HEATMAP_MONTHS`, `HYDRATION_DEFAULT_AMOUNT_ML`                                                          | constants                                                                           |
| 6   | `docs/business/notifications.md` §2 "Local-only signals"   | Replace "hydration reminder (BR-TLS-05)" with "habit reminders (BR-TLS-09, BR-TLS-12)"                                                                                                                                                                                                                   | —                                                                                   |
| 7   | `docs/features/productivity-tools.md` §C                   | Rewrite habit requirements (FR-TLS-10…12), add full API table (append/remove check-ins, range query), UI (tab, editor, heatmap, archive), new FR-TLS-21…24, new AC-TLS-10…15; rewrite AC-TLS-09 for habit reminders; update test requirements                                                            | FR-TLS-10…12 (changed), FR-TLS-21…24 (new), AC-TLS-09 (changed), AC-TLS-10…15 (new) |
| 8   | `docs/features/productivity-tools.md` §D                   | Deprecate FR-TLS-13 and FR-TLS-15, keep FR-TLS-14 (logging) with habit-sourced logs, remove the `/settings/hydration` scheduling UI                                                                                                                                                                      | FR-TLS-13, FR-TLS-15 (deprecated), FR-TLS-14 (changed)                              |
| 9   | `docs/features/focus-sessions.md` §2, §3 (flow 3), §8      | Add the due-habits section to session scope, active-session flow, and session UI (reference FR-TLS-24, no duplicated rule)                                                                                                                                                                               | —                                                                                   |
| 10  | `docs/features/analytics.md` §"Dashboard"                  | "Today's habits" now shows per-habit progress (e.g. 3/10); water counter stays sourced from `HydrationLog`                                                                                                                                                                                               | —                                                                                   |
| 11  | `docs/features/users.md` §1, §3, §8                        | Remove "hydration" from the preferences/settings lists; replace `/settings/hydration` with a link to `/habits` for water reminders                                                                                                                                                                       | —                                                                                   |
| 12  | `docs/features/android-app.md` §4 (productivity-tools row) | Replace "hydration reminders (WorkManager/AlarmManager)" with "habit reminders"; add habit schedules and heatmap to the P5 parity row                                                                                                                                                                    | —                                                                                   |
| 13  | `docs/features/README.md` §1                               | Update the productivity-tools row description (habits with schedules/targets/heatmap, in-session habits, hydration logs)                                                                                                                                                                                 | —                                                                                   |
| 14  | `docs/architecture/database.md` §3                         | `habit_check_ins`: unique (`habit_id`, `local_date`, `sequence`); `hydration_logs`: unique `habit_check_in_id`; note new habit columns                                                                                                                                                                   | —                                                                                   |
| 15  | `docs/architecture/frontend.md` §2                         | Add `HabitReminderProvider` to the providers list; note the `habits` feature slice                                                                                                                                                                                                                       | —                                                                                   |
| 16  | `docs/architecture/android.md` §1 (stack line)             | Replace "hydration in P5" with "habit reminders in P5" (WorkManager/AlarmManager)                                                                                                                                                                                                                        | —                                                                                   |
| 17  | `docs/ROADMAP.md` M6-01, M6-02                             | Expand M6-01 scope and _Done when_ (schedule modes, targets, heatmap, due habits, AC-TLS-04…06, 09…13, 15); narrow M6-02 to hydration logs + seeded water habit (AC-TLS-14)                                                                                                                              | —                                                                                   |
| 18  | `docs/PROJECT_STATE.md` §2, §5                             | M6-01/M6-02 notes "spec changed by CR-0001"; add a status-log line                                                                                                                                                                                                                                       | —                                                                                   |
| 19  | `docs/CHANGELOG.md` `[Unreleased]`                         | `Added`: habit schedules, daily targets, heatmap, in-session habits. `Changed`: count-based check-ins, hydration as a preset habit. `Deprecated`: separate hydration reminder settings                                                                                                                   | —                                                                                   |

### 4.2 Code & roadmap impact

| Area                           | Impact                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Implemented WPs affected       | None. No product code is implemented (M0 not started); the scaffold's `habits`/`hydration` placeholders were never authoritative                                                                                                                                                                                                                                                                                                |
| New / changed WPs in ROADMAP   | No new WP ids: M6-01 (Habits) grows into schedule modes + heatmap + session panel; M6-02 (Hydration) shrinks to logs + seeded water habit + dashboard totals                                                                                                                                                                                                                                                                    |
| Database / API breaking?       | Not released, so no breaking change for clients. Schema: `habits` +8 columns; `habit_check_ins` +3 columns and a changed unique index; `hydration_logs` +`habit_check_in_id`; `UserPreferences.hydration` JSON field removed. API: `PUT /habits/:id/check-ins/:date` replaced by `POST /habits/:id/check-ins` + `DELETE /habits/:id/check-ins/:date`; new `GET /habits/:id/check-ins`; new error code `HABIT_CHECKIN_NOT_FOUND` |
| New dependencies / ADR needed? | None. Heatmap is a CSS grid over existing components (no chart library beyond the approved Recharts, which is not needed); reminder engine is browser APIs only (`BroadcastChannel`, `Notification`)                                                                                                                                                                                                                            |
| Tests                          | Unit: streak with daily targets, due-habit computation, reminder schedule generator (fixed clock). API e2e: AC-TLS-04…07, 10, 12…15. Playwright: habit CRUD, heatmap render, session panel shows only due habits                                                                                                                                                                                                                |

### 4.3 Risks & open points

- **Unbounded check-ins.** The target is not a cap by decision, so a day may hold more check-ins than the target. Heatmap intensity is capped at 100% (count ÷ target, min 1) so extra logs cannot distort the wall; rate limiting is deployment-level, not a business rule.
- **User expectation for WEEKLY habits.** A 3×/week habit produces no reminders. Stated in FR-TLS-21 and the habits UI copy; users who want daily nudges must choose `DAILY`.
- **Reminder leadership across tabs.** Replaces the hydration-only `BroadcastChannel('fokuslah-hydration')`; the leader must be re-elected when the leader tab closes, otherwise reminders stop. Covered by BR-TLS-12 and AC-TLS-09.
- **Hydration migration semantics.** Users who had hydration reminders enabled get the seeded water habit only if it is created by the seed/backfill. The seed creates it for new users; existing users (none yet) would need a one-off job. Not a blocker because no accounts exist.
- **Timezone/DST.** Reminders use the user's `timezone`; interval windows do not cross midnight, so DST shifts only move the window boundaries.
- **Heatmap payload.** 12 months per habit × ≤ 30 habits is ≤ ~11k day entries if fetched per habit; the range endpoint is per habit and the UI loads it lazily, so no bulk endpoint is specified.
- **`HABIT_ACTIVE_MAX` is the canonical constant.** It is already present in `limits.ts`; this CR also lists it in §13, and FR-TLS-10 references it so the value has one home.

## 5. Application Log

| Commit    | Summary                                                                   |
| --------- | ------------------------------------------------------------------------- |
| `c6afea7` | Applied the monthly habit cadence (frequency, `timesPerMonth`, AC-TLS-10) |
| `eb69a66` | Product scope: habit schedules, streak wall and in-session habits         |
| `d4cd4cd` | Business rules, glossary, domain model and the habit API requirements     |
| `0cc53a5` | Feature specs: due habits in sessions, dashboard progress, users settings |
| `5514c87` | Architecture: database columns, frontend reminder provider, Android stack |
| `aa9f7d6` | Roadmap: M6-01 expanded, M6-02 narrowed                                   |
| `456f806` | PROJECT_STATE: M6-01 note and status log                                  |
| `42d6c4d` | CHANGELOG entries                                                         |
| `359da92` | Renamed the hydration feature section to logs                             |

`pnpm docs:check`: passed (2026-12-02, 174 files, 582 IDs, 1306 references).

Application notes:

- The existing `HABIT_ACTIVE_MAX` constant name is retained (it matches `TASK_ACTIVE_MAX` / `DEVICE_ACTIVE_MAX`) and replaces the earlier draft name `HABIT_MAX_ACTIVE`.
- `HABIT_INTERVAL_MINUTES_DEFAULT` is set to 30 minutes; the seeded water habit overrides it with 45.
- Post-application audit closed: AC-TLS-09 is owned by M6-01, BR-TLS-09 now states reminder delivery, and the heatmap denominator is explicitly `dailyTarget`.

## 6. Monthly cadence (added 2026-12-02, user-approved)

`Habit.frequency` becomes `DAILY | WEEKLY | MONTHLY`:

- `DAILY` keeps `dailyTarget` (default 1).
- `WEEKLY` keeps `timesPerWeek` (1–7).
- `MONTHLY` adds `timesPerMonth` (1–31); a month is met with that many check-ins. The current incomplete month never breaks a streak (same rule as the current week).
- AC-TLS-10: a `MONTHLY` habit (4×/month) with 4 check-ins in each of the last 2 completed months and 1 this month has `currentStreak = 2`.

The monthly cadence was applied first; the remaining edits below are included in the 2026-12-02 application:

| #   | File & section                             | Edit                                    |
| --- | ------------------------------------------ | --------------------------------------- |
| 1   | `docs/business/domain-model.md` §5.3       | frequency enum + `timesPerMonth`        |
| 2   | `docs/business/feature-rules.md` BR-TLS-04 | monthly streak rule                     |
| 3   | `docs/features/productivity-tools.md` §C   | monthly fields, endpoints and AC-TLS-10 |
| 4   | `docs/ROADMAP.md` M6-01                    | done when AC-TLS-04…06, 09…13, 15       |
| 5   | `docs/PROJECT_STATE.md` known issues 20/21 | (CR-0012 items, unrelated)              |
