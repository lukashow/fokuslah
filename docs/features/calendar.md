# Feature: Calendar & Time Planning

| Phase                                                                         | Domain keys | Depends on                                                              | Rules                                     |
| ----------------------------------------------------------------------------- | ----------- | ----------------------------------------------------------------------- | ----------------------------------------- |
| P1 (P3 adds AI-scheduled blocks and deadlines via [planner.md](./planner.md)) | `calendar`  | tasks, focus-sessions, users (timezone, `weekStartsOn`, planning prefs) | BR-CAL-*, BR-TLS-07, BR-SES-22, BR-GEN-03 |

## 1. Purpose

Let users describe their week — when they can focus, when they cannot, and how much flexible personal time they want — and reserve focus time for specific tasks. The calendar is the single place where time is planned; the Phase 3 planner writes into it.

## 2. Scope

**In:** day/week/month views; one-off events (busy or not, countdowns); recurring available focus windows (preferred or not); recurring fixed unavailable blocks (classes, sleep, …) with date ranges and cross-midnight support; flexible blocks with auto-placement; task blocks (drag a task onto the calendar, move, resize, start a session from a block, mark done); free-time computation; completed focus sessions overlay; countdown widget; block-start reminders.
**Out:** external calendar sync/import, shared calendars, recurrence for one-off events (use fixed blocks), AI scheduling (P3).

## 3. User Flows

1. **Set up my week** (`/calendar/setup`, also onboarding step "Your week"): a weekly 7-column grid with 15-min snapping.
   - Paint **available focus time** (toggle "preferred").
   - Add **fixed blocks**: title, category, weekdays, start/end time, optional "from/until" dates (e.g. semester), color. Sleep 23:30–07:00 is entered once.
   - Add **flexible blocks**: title, category, duration, times per week, allowed days, allowed hours.
2. **Week view** (`/calendar?view=week&date=…`): time grid showing (back to front) availability shading (preferred darker), fixed blocks (hatched), events, flexible placements (dashed border; "auto" badge if placed automatically), task blocks (solid, task title; large-task color in P3), completed sessions (thin bar in the gutter with productivity %). Side panel: to-do list (draggable tasks), unplaced flexible occurrences (draggable), free time this week (hours).
3. **Create a task block:** drag a task from the side panel onto the grid (default length = `estimatedMinutes` clamped to 25–120, else 50) → resize/move by drag (keyboard: arrow keys move 15 min, Shift+arrows resize) → warnings shown if outside free time.
4. **Place flexible time:** drag an unplaced occurrence (or an auto-placed one) to another slot → becomes `USER` placement (locked). "Let Fokuslah! place it" returns it to auto.
5. **Start from a block:** click a block → popover: task, time, status, "Start focus session" (opens `/focus` with task and `taskBlockId` pre-filled), "Mark done", "Cancel block", "Delete".
6. **Day view:** same layers for one day plus an agenda list. **Month view:** per day: events, deadlines (P3), count of task blocks and total planned focus minutes, completed productive minutes; click a day → day view.
7. **Countdowns:** events with "Show countdown" appear on the dashboard (BR-TLS-07).

## 4. Functional Requirements

| ID        | Requirement                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FR-CAL-01 | All recurring items are stored as local times + weekdays and expanded per BR-CAL-01 for the requested range in the user's timezone. Expansion and free-time computation are pure functions in `apps/api/src/modules/calendar/scheduling/` with unit tests covering cross-midnight items and DST zones.                                                                                                                                                        |
| FR-CAL-02 | `GET /calendar` returns a single aggregated `CalendarViewSchema` for `from..to` (≤ 62 days): `availability[]` (occurrences with `isPreferred`, `isDefault`), `fixed[]` (occurrences), `events[]`, `flexible[]` (placements + `unplaced[]` per week with warnings), `taskBlocks[]` (with task title/status, large task id/color in P3), `deadlines[]` (P3), `sessions[]` (ended sessions: start, end, productive minutes, productivity %), `freeMinutesByDay`. |
| FR-CAL-03 | Availability windows are replaced as a whole (`PUT`); the server validates no overlap per weekday after expansion (cross-midnight windows included) → `409 AVAILABILITY_OVERLAP`.                                                                                                                                                                                                                                                                             |
| FR-CAL-04 | Fixed blocks, flexible blocks, events: CRUD with limits from domain-model §5. Deleting a flexible block deletes its future placements. Changing `durationMinutes`/`timesPerWeek` of a flexible block regenerates its future `AUTO` placements and flags affected `USER` placements with `hasConflict` if their duration no longer matches (user must re-place).                                                                                               |
| FR-CAL-05 | Flexible auto-placement per BR-CAL-06/07 runs in the `calendar-schedule` job (debounced per user) and daily for next week. API responses that change calendar inputs return immediately; clients receive `calendar:updated` when placement finishes.                                                                                                                                                                                                          |
| FR-CAL-06 | Task blocks per BR-CAL-04/08. Creating a block for a task without `estimatedMinutes` is allowed. Status transitions: `PLANNED → DONE                                                                                                                                                                                                                                                                                                                          | CANCELLED | MISSED`; `MISSED → DONE`(user may still mark done later);`DONE → PLANNED` only if the block is in the future. |
| FR-CAL-07 | Reminder: `TASK_BLOCK_STARTING` 5 min before a `PLANNED` block if no session is active (job `block-reminders` every minute, idempotent by dedupe key).                                                                                                                                                                                                                                                                                                        |
| FR-CAL-08 | Every calendar mutation emits `calendar:updated { from, to }` to the user's room so other open clients refetch the affected range.                                                                                                                                                                                                                                                                                                                            |
| FR-CAL-09 | `GET /calendar/free-time?from&to` returns free focus intervals (BR-CAL-03) — used by the setup wizard ("You have 18 h of focus time per week") and by the planner.                                                                                                                                                                                                                                                                                            |

## 5. Data

`AvailabilityWindow`, `FixedBlock`, `FlexibleBlock`, `FlexiblePlacement`, `TaskBlock`, `CalendarEvent` — [domain-model.md §5](../business/domain-model.md#5-productivity-tools-phase-1).

## 6. API

| Method & path                                                    | Request                                                            | Response                                                           | Errors                                                                                           |
| ---------------------------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| `GET /calendar`                                                  | `from`, `to` (dates)                                               | `CalendarViewSchema`                                               | `VALIDATION_FAILED`, `CALENDAR_RANGE_TOO_LARGE`                                                  |
| `GET /calendar/free-time`                                        | `from`, `to`                                                       | `{ intervals: { startsAt, endsAt, isPreferred }[], totalMinutes }` | 〃                                                                                               |
| `GET /calendar/countdowns`                                       | —                                                                  | `CountdownItem[]` (≤ 3)                                            | —                                                                                                |
| `GET /availability-windows`                                      | —                                                                  | `AvailabilityWindow[]` (+ `isDefault` flag when none)              | —                                                                                                |
| `PUT /availability-windows`                                      | `ReplaceAvailabilityWindowsSchema`                                 | `AvailabilityWindow[]`                                             | `AVAILABILITY_OVERLAP`, `AVAILABILITY_LIMIT`                                                     |
| `GET/POST /fixed-blocks`, `PATCH/DELETE /fixed-blocks/:id`       | `Create/UpdateFixedBlockSchema`                                    | `FixedBlock`                                                       | `FIXED_BLOCK_NOT_FOUND`, `FIXED_BLOCK_LIMIT`                                                     |
| `GET/POST /flexible-blocks`, `PATCH/DELETE /flexible-blocks/:id` | `Create/UpdateFlexibleBlockSchema`                                 | `FlexibleBlock`                                                    | `FLEXIBLE_BLOCK_NOT_FOUND`, `FLEXIBLE_BLOCK_LIMIT`                                               |
| `PUT /flexible-placements/:id`                                   | `{ startsAt }` (user placement)                                    | `FlexiblePlacement`                                                | `FLEXIBLE_PLACEMENT_NOT_FOUND`, `CALENDAR_SLOT_CONFLICT`, `VALIDATION_FAILED` (outside its week) |
| `DELETE /flexible-placements/:id/user-placement`                 | —                                                                  | `FlexiblePlacement` (back to auto)                                 | `FLEXIBLE_PLACEMENT_NOT_FOUND`                                                                   |
| `GET/POST /calendar-events`, `PATCH/DELETE /calendar-events/:id` | `Create/UpdateCalendarEventSchema` (incl. `isBusy`, `isCountdown`) | `CalendarEvent`                                                    | `CALENDAR_EVENT_NOT_FOUND`                                                                       |
| `POST /task-blocks`                                              | `CreateTaskBlockSchema` `{ taskId, startsAt, endsAt }`             | `201 TaskBlock`                                                    | `TASK_NOT_FOUND`, `TASK_BLOCK_OVERLAP`, `VALIDATION_FAILED`                                      |
| `PATCH /task-blocks/:id`                                         | `UpdateTaskBlockSchema` (`startsAt`, `endsAt`, `status`)           | `TaskBlock`                                                        | `TASK_BLOCK_NOT_FOUND`, `TASK_BLOCK_OVERLAP`, `TASK_BLOCK_INVALID_STATUS`                        |
| `DELETE /task-blocks/:id`                                        | —                                                                  | `204`                                                              | `TASK_BLOCK_NOT_FOUND`                                                                           |

`GET /calendar-events?from&to` from the earlier spec is superseded by `GET /calendar`.

## 7. Realtime Events

`calendar:updated` (S→C, `user:{id}`): `{ from, to, reason: 'INPUT_CHANGED' | 'PLACEMENT' | 'REBALANCE' | 'STATUS' }`.

## 8. UI

Routes: `/calendar` (query `view=day|week|month`, `date=YYYY-MM-DD`), `/calendar/setup`. Components in `apps/web/features/calendar/components/`: `WeekGrid`, `DayGrid`, `MonthGrid`, `TimeLayer` renderers, `TaskSidePanel`, `BlockPopover`, `FixedBlockForm`, `FlexibleBlockForm`, `AvailabilityPainter`. Built with plain React + Tailwind + `@dnd-kit/core` for drag and drop (approved addition). Times rendered with `date-fns` + `@date-fns/tz` in the user timezone (not the browser's). Required states: loading skeleton grid, empty week ("Set up your week" CTA), default-availability banner, conflict badges, unplaced flexible warnings, offline (read-only).

Accessibility: every block is a focusable button with an accessible name ("Task block: Read chapter 3, Monday 14:00–14:50"); drag operations have keyboard equivalents; the month view has a list alternative.

## 9. Platform Notes

Android P5: day and week views (Compose), task blocks list, start session from block, flexible placement drag (long-press), setup via simplified list editors.

## 10. Acceptance Criteria

| ID        | Criterion                                                                                                                                                                           |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-CAL-01 | A fixed block "Sleep" Mon–Sun 23:30–07:00 expands to an occurrence from Monday 23:30 to Tuesday 07:00 and removes that time from free focus time.                                   |
| AC-CAL-02 | In `Europe/Berlin`, an availability window 01:30–03:30 on the spring DST day expands to 03:00–03:30 (local) per BR-CAL-01 (unit test).                                              |
| AC-CAL-03 | Two availability windows on Monday 09:00–12:00 and 11:00–13:00 → 409 `AVAILABILITY_OVERLAP`.                                                                                        |
| AC-CAL-04 | With no availability windows, free time on a day without other items is 08:00–22:00.                                                                                                |
| AC-CAL-05 | A flexible block (120 min × 3/week, window 18:00–23:00, all days) with an empty calendar auto-places 3 occurrences on 3 different days, each 21:00–23:00 (latest start, BR-CAL-06). |
| AC-CAL-06 | Adding a busy event over an `AUTO` placement re-places it; over a `USER` placement it sets `hasConflict` and does not move it.                                                      |
| AC-CAL-07 | Creating two overlapping task blocks → 409 `TASK_BLOCK_OVERLAP`; a block outside availability is created with `outsideAvailability = true`.                                         |
| AC-CAL-08 | Starting a session from a block and completing it marks the block `DONE`; a `PLANNED` block that ended 61 min ago becomes `MISSED`.                                                 |
| AC-CAL-09 | Range > 62 days → 400 `CALENDAR_RANGE_TOO_LARGE`.                                                                                                                                   |
| AC-CAL-10 | Week view renders all layers for a seeded week; dragging a task onto Wednesday 14:00 creates a block (Playwright).                                                                  |
| AC-CAL-11 | Marking a task `DONE` cancels its future `PLANNED` blocks.                                                                                                                          |

## 11. Test Requirements

Unit: expansion, free-time, flexible auto-placement, overlap checks (property-style tests over random weeks; DST zones `Europe/Berlin`, `America/New_York`; plus `Asia/Kuala_Lumpur`). API e2e: AC-CAL-01…09, 11 with a fixed clock. Playwright: AC-CAL-10, setup wizard flow, block → start session.
