# Feature: Productivity Tools

| Phase | Domain keys                                | Depends on  | Rules               |
| ----- | ------------------------------------------ | ----------- | ------------------- |
| P1    | `tasks`, `habits`, `hydration`, `ambience` | auth, users | BR-TLS-*, BR-GEN-03 |

The Pomodoro timer utility from the scope **is** the focus session feature (an unmonitored session is a plain Pomodoro timer); it is not a separate entity. The calendar is specified separately in [calendar.md](./calendar.md).

---

## A. To-do List (`tasks`)

### Requirements

| ID         | Requirement                                                                                                                                                                                                                                                                                                                                                                            |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FR-TLS-01  | CRUD on tasks (`title`, `notes`, `priority`, `dueDate`, `status`, `estimatedMinutes`, optional `createdInSessionId`, optional `parentId`). `parentId` follows BR-TLS-13. Status transitions: any of `TODO`, `IN_PROGRESS`, `DONE` to any other; `DRAFT → TODO` only via planner acceptance (P3). Setting `DONE` completes all non-done descendants (BR-TLS-15) and cancels their and its own future `PLANNED` task blocks (BR-CAL-08). |
| FR-TLS-02  | Ordering per BR-TLS-16 with drag-and-drop; `POST /tasks/reorder` receives `{ parentId?, ids }` — the full ordered id list of one parent's children (root level when `parentId` is absent). In P3, staged subtasks are grouped by stage task and ordered within the stage. |
| FR-TLS-03  | Filters: status (default `TODO`+`IN_PROGRESS`), due (today, overdue, upcoming, none — a subtask's own `dueDate` applies), scheduled (has a future `PLANNED` block / unscheduled), project (P3), created in session. Search by title (case-insensitive contains; a parent matches when its subtree contains a hit). |
| FR-TLS-04  | Tasks are selected when starting a focus session (focus-sessions.md) and dragged onto the calendar to create task blocks (calendar.md). The task detail shows linked sessions, total productive time (`productiveSecondsTotal`) vs `estimatedMinutes`, and its task blocks.                                                                                                            |
| FR-TLS-05  | Max 2000 non-done tasks per user.                                                                                                                                                                                                                                                                                                                                                      |
| FR-TLS-05a | `GET /tasks/panel?sessionId=` returns the session task panel data in one call: selected tasks (current first), next subtasks of the same project(s) (≤ 5, P3), to-do items due today or overdue (any hierarchy level), and up to 10 undated top-ordered items (deduplicated). P3 stage tasks group the same task IDs for display without changing selection or membership; do not count a task twice. |
| FR-TLS-25 | Subtask CRUD: `POST /tasks` accepts optional `parentId` (BR-TLS-13 validation → `400 TASK_PARENT_INVALID`, `400 TASK_SUBTASK_LIMIT`); `PATCH /tasks/:id` may change `parentId` (cycle-checked). Every task response includes `parentId`, `subtaskCount`, and computed `deadlineAfterAncestor` (BR-TLS-14). |
| FR-TLS-26 | The `/tasks` list renders the hierarchy nested: indented children, expand/collapse per parent, collapse state persisted client-side. Each task at every level has a due-date picker; a task with `deadlineAfterAncestor = true` shows a warning with the ancestor's date. Quick-add inside a subtree sets that parent's `parentId`. |
| FR-TLS-27 | `DELETE /tasks/:id` deletes the whole subtree (BR-TLS-13); the client shows a confirm dialog naming the descendant count and the future blocks to be cancelled. |
| FR-TLS-28 | The Add-task panel offers **Plan task for me**. The dialog accepts 1–3 PDF/JPG/JPEG/PNG files at most 1 MB each plus an optional 250-character context note. `POST /tasks/plan` sends memory-only files to the configured AI model and returns suggested tasks (`title`, `dueDate`, `estimatedMinutes`, `priority`) and a 1–2 paragraph overall rationale. The user ticks individual suggestions or **Select all**, then creates them as normal tasks. Completed tasks remain authored as `TODO`; no planner project or stage is created. |
| FR-TLS-29 | Web Add task shows optional **Task details** below Title (existing notes field). **Fill it for me** uses title and optional current details to propose priority and estimate; it does not save the task. Show **Generating…** while pending, prevent repeat clicks, and retain input on error. |

### API

| Method & path         | Request               | Response                                                                  | Errors                                  |
| --------------------- | --------------------- | ------------------------------------------------------------------------- | --------------------------------------- |
| `GET /tasks`          | `TaskListQuerySchema` | `Paginated<Task>`                                                         | —                                       |
| `POST /tasks`         | `CreateTaskSchema` (incl. optional `parentId`) | `201 Task` (incl. `parentId`, `subtaskCount`, `deadlineAfterAncestor`) | `TASK_LIMIT`, `TASK_PARENT_INVALID`, `TASK_SUBTASK_LIMIT` |
| `GET /tasks/:id`      | —                     | `TaskDetailSchema` (task + linked session stats)                          | `TASK_NOT_FOUND`                        |
| `PATCH /tasks/:id`    | `UpdateTaskSchema` (incl. `parentId`, `dueDate`) | `Task` | `TASK_NOT_FOUND`, `TASK_INVALID_STATUS`, `TASK_PARENT_INVALID` |
| `DELETE /tasks/:id`   | —                     | `204` (session task rows keep `taskTitleSnapshot`; future blocks deleted) | `TASK_NOT_FOUND`                        |
| `POST /tasks/reorder` | `{ parentId?: uuid, ids: uuid[] }` | `204` | `TASK_NOT_FOUND`, `TASK_PARENT_INVALID` |
| `POST /tasks/plan`    | multipart `files[]` (1–3 PDF/JPEG/PNG, ≤ 1 MB each) + optional `context` (≤ 250 chars) | `{ tasks, rationale }` | `DOCUMENT_TOO_LARGE`, `DOCUMENT_TYPE_UNSUPPORTED`, `AI_PROVIDER_UNAVAILABLE`, `AI_INVALID_OUTPUT` |
| `GET /tasks/panel`    | `sessionId`           | `SessionTaskPanelSchema`                                                  | `SESSION_NOT_FOUND`                     |


**CR-0049:** `POST /tasks/fill` accepts `TaskFillRequestSchema` (title and optional notes) and returns `200 TaskFillResultSchema`. Existing title-only requests remain valid.

### UI

`/tasks`: the Add-task panel offers **Plan task for me** beside Add task; its dialog lists selected assignment files, a 250-character context field and reviewable tasks with an overall rationale. The list itself is nested per FR-TLS-26 with quick-add input (Enter to add), inline edit, checkbox to complete, priority badge, due-date picker at every level, estimate input, "scheduled" indicator, drag handle (also draggable onto the calendar side panel; any level may be dragged), stage-task groups (P3), filters, empty state.

---

## B. Calendar

Moved to [calendar.md](./calendar.md) (day/week/month views, availability, fixed and flexible time, task blocks, countdowns).

---

## C. Habit Tracker (`habits`)

| ID        | Requirement                                                                                                                                                                                                                                                       |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FR-TLS-10 | CRUD habits (max `HABIT_ACTIVE_MAX` active). Archive instead of delete when check-ins exist (delete allowed, cascades check-ins, with confirmation).                                                                                                              |
| FR-TLS-11 | Append and remove check-ins per occurrence (BR-TLS-08). Appending is idempotent by `clientRequestId`; removing deletes the latest occurrence for that local date.                                                                                                 |
| FR-TLS-12 | Each habit returns `currentStreak`, `longestStreak` (BR-TLS-04), the last `HABIT_STREAK_WINDOW_DAYS` days of check-ins for display, and today's progress.                                                                                                         |
| FR-TLS-21 | Schedule validation: `TIME_OF_DAY` accepts 1–3 `reminderTimes`; `INTERVAL` accepts `intervalMinutes` 15–180 and `activeFrom < activeTo` on the same local day (default 09:00–22:00) and requires `DAILY`. `WEEKLY` and `MONTHLY` habits carry no timed reminders. |
| FR-TLS-22 | The seed creates one active water habit per user (`INTERVAL`, every 45 min, 09:00–22:00, target 10, `hydrationAmountMl` 250); each check-in writes a `HydrationLog`, and removing the check-in removes its log.                                                   |
| FR-TLS-23 | `/habits` shows a per-habit GitHub-style heatmap for the last `HABIT_HEATMAP_MONTHS` months plus an all-habits overview; intensity is `min(checkIns ÷ dailyTarget, 1)` (BR-TLS-10).                                                                               |
| FR-TLS-24 | The active session shows only due habits (BR-TLS-11) with progress `count / target`; checking one off records it for the session's local date and updates streak and progress without leaving the session.                                                        |

| Method & path                        | Request                                | Response             | Errors                                                                     |
| ------------------------------------ | -------------------------------------- | -------------------- | -------------------------------------------------------------------------- |
| `GET /habits`                        | `includeArchived?`                     | `HabitWithStats[]`   | —                                                                          |
| `POST /habits`                       | `CreateHabitSchema`                    | `201 HabitWithStats` | `HABIT_LIMIT`                                                              |
| `PATCH /habits/:id`                  | `UpdateHabitSchema` (incl. `archived`) | `HabitWithStats`     | `HABIT_NOT_FOUND`, `HABIT_LIMIT`                                           |
| `DELETE /habits/:id`                 | —                                      | `204`                | 〃                                                                         |
| `POST /habits/:id/check-ins`         | `{ localDate?, clientRequestId? }`     | `HabitWithStats`     | `HABIT_NOT_FOUND`, `HABIT_CHECKIN_DATE_INVALID`                            |
| `DELETE /habits/:id/check-ins/:date` | —                                      | `HabitWithStats`     | `HABIT_NOT_FOUND`, `HABIT_CHECKIN_NOT_FOUND`, `HABIT_CHECKIN_DATE_INVALID` |
| `GET /habits/:id/check-ins`          | `from`, `to`                           | `HabitCheckIn[]`     | `HABIT_NOT_FOUND`, `VALIDATION_FAILED`                                     |

`localDate` defaults to the user's current local date. A local date is met when its check-ins reach the habit's target (BR-TLS-10).

UI: `/habits` page with a habit list, an editor for cadence, target, schedule mode and reminders, a GitHub-style heatmap per habit, an all-habits overview and archived habits on demand. Dashboard "Today's habits" shows progress `n / target` with tap-to-check. WEEKLY habits show a "days left this week" counter. The active focus session shows only due habits (FR-TLS-24).

---

## D. Hydration Logs (`hydration`)

| ID        | Requirement                                                                                                                                                                                                                                                                  |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FR-TLS-13 | ~~Reminder scheduling is client-side per BR-TLS-05 using settings in `UserPreferences.hydration`. Delivery: in-app toast + soft sound; OS notification via the Notification API if permission granted and the tab is hidden.~~ **Deprecated by CR-0001** → see FR-TLS-21…24. |
| FR-TLS-14 | "I drank water" writes a `HydrationLog` (default 250 ml) through the seeded water habit's check-in; the dashboard shows today's total and count.                                                                                                                             |
| FR-TLS-15 | ~~Reminder timer resets after a log. Multiple open tabs coordinate via `BroadcastChannel('fokuslah-hydration')` so only one tab shows the reminder.~~ **Deprecated by CR-0001** → see BR-TLS-12.                                                                             |

| Method & path                 | Request         | Response             |
| ----------------------------- | --------------- | -------------------- |
| `POST /hydration-logs`        | `{ amountMl? }` | `201 HydrationLog`   |
| `GET /hydration-logs/summary` | `date`          | `{ totalMl, count }` |
| `DELETE /hydration-logs/:id`  | —               | `204`                |

Settings UI: none. Water reminders are configured on the seeded water habit at `/habits` (FR-TLS-21…22); hydration logs stay available for manual entry and dashboard totals. Deleting a log written by a water-habit check-in is rejected (`404`); remove the check-in instead, which cascades to its log.

---

## E. Ambience: Music & Backgrounds (`ambience`)

| ID        | Requirement                                                                                                                                                                                                                                                           |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FR-TLS-16 | Built-in catalog (`MediaAsset`) seeded from files in `apps/web/public/media/music/` and `apps/web/public/media/backgrounds/`; every asset must have a recorded license (royalty-free/CC0/CC-BY with attribution shown in an "Attributions" dialog).                   |
| FR-TLS-17 | Music player: play/pause, next/previous, loop one/all, shuffle, volume; persists across route navigation (single `<audio>` element in a root provider, state in a Zustand store). Playback starts only after a user gesture (browser autoplay policy).                |
| FR-TLS-18 | Optional: auto-pause music during breaks (preference `ambience.pauseMusicOnBreak`, default false).                                                                                                                                                                    |
| FR-TLS-19 | Background: none, built-in image, built-in looping video (muted, `playsinline`), built-in animated scene (cozy fireplace, self-hosted), or a user YouTube video per BR-TLS-06. Background renders behind the active session page (and optionally the dashboard). Reduced-motion users get the poster image instead of video or animation. The active session's **Help me to pick one** shuffle uses only a different first-party background, never a YouTube asset. |
| FR-TLS-20 | Selected music/background are saved to `UserPreferences.ambience`.                                                                                                                                                                                                    |

| Method & path             | Response                     |
| ------------------------- | ---------------------------- |
| `GET /media-assets?kind=` | `MediaAsset[]` (active only) |

Admin management of media assets: see [admin.md](./admin.md).

---

## Acceptance Criteria

| ID        | Criterion                                                                                                                                                       |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-TLS-01 | Creating three tasks then reordering to [3,1,2] persists that order after reload.                                                                               |
| AC-TLS-02 | Marking a task DONE sets `completedAt`; reopening clears it.                                                                                                    |
| AC-TLS-03 | `GET /tasks/panel` for a session with selected task T returns T first, then overdue/today items, without duplicates.                                            |
| AC-TLS-04 | A DAILY habit with `dailyTarget = 1` checked today, yesterday and the day before has `currentStreak = 3`; unchecking yesterday sets it to 1.                    |
| AC-TLS-05 | A WEEKLY habit (3×/week) with 3 check-ins in each of the last 2 completed weeks and 1 this week has `currentStreak = 2`.                                        |
| AC-TLS-06 | Check-in for tomorrow → 400 `HABIT_CHECKIN_DATE_INVALID`.                                                                                                       |
| AC-TLS-07 | YouTube URL `https://youtu.be/dQw4w9WgXcQ?t=10` stores id `dQw4w9WgXcQ`; `https://evil.com/youtube.com/x` is rejected.                                          |
| AC-TLS-08 | Navigating between dashboard and session page does not interrupt music playback.                                                                                |
| AC-TLS-09 | With two tabs open, a habit reminder appears in only one.                                                                                                       |
| AC-TLS-10 | A `MONTHLY` habit (4×/month) with 4 check-ins in each of the last 2 completed months and 1 this month has `currentStreak = 2`.                                  |
| AC-TLS-11 | A `TIME_OF_DAY` habit with reminders at 07:00 and 19:00 produces two reminders per day; the same habit set to `WEEKLY` produces none.                           |
| AC-TLS-12 | An `INTERVAL` habit (target 3, every 30 min, 09:00–22:00) reminds at 09:00 and 09:30, stops after the third check-in, and rejects `activeFrom ≥ activeTo`.      |
| AC-TLS-13 | The `/habits` heatmap renders 12 months; a day with 10 of 10 check-ins and a day with 20 of 10 both render at full intensity, and a zero day renders empty.     |
| AC-TLS-14 | Checking in the seeded water habit writes one 250 ml `HydrationLog`; removing that check-in removes the log and restores the dashboard total.                   |
| AC-TLS-15 | In a 14:00 focus session, a 07:00 workout is hidden while a 09:00–22:00 water habit is shown; checking it off updates its progress without leaving the session. |
| AC-TLS-16 | Creating task A (due 2026-12-10) with subtask B (due 2026-12-12, `parentId = A`) succeeds and B reports `deadlineAfterAncestor = true`; a grandchild under B is accepted; making B's child a parent of B (cycle) returns 400 `TASK_PARENT_INVALID`. |
| AC-TLS-17 | Marking A (from AC-TLS-16) DONE sets `completedAt` on A and B and cancels their future `PLANNED` blocks; reopening A clears only A's `completedAt`. |
| AC-TLS-18 | Reordering B's children to a new order persists after reload; a reorder whose ids include a task of another parent returns 400 `TASK_PARENT_INVALID`. |
| AC-TLS-19 | In `/tasks`, collapsing a parent hides its subtree and the collapse state survives a page reload. |

## Test Requirements

Unit: habit streak function with daily targets (shared), due-habit computation, reminder schedule generator with a fixed clock (AC-TLS-11), YouTube id parser (shared validator), task reorder logic. API e2e: AC-TLS-04…07, 10, 12…15. Playwright: habit CRUD, heatmap render, session panel shows only due habits, AC-TLS-08, AC-TLS-09 (two tabs), quick-add task.
