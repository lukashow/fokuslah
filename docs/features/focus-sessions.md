# Feature: Focus Sessions (Pomodoro)

| Phase | Domain keys      | Depends on                                 | Rules                                                      |
| ----- | ---------------- | ------------------------------------------ | ---------------------------------------------------------- |
| P1    | `focus-sessions` | auth, users, tasks, calendar (task blocks) | BR-SES-_, BR-PRD-_, BR-GOAL-04, BR-GEN-01/02/04, BR-CAL-08 |

## 1. Purpose

The core of Fokuslah!: structured Pomodoro sessions with a server-authoritative timer that stays consistent across devices, records attention violations, and produces productivity metrics.

## 2. Scope

**In:** session setup, presets and custom timers, task selection (0–5 tasks, one current), starting from a calendar task block, start/pause/resume/extend/skip-break/advance/end, switching tasks during a session, session task panel, due-habits panel, session host and heartbeats, multi-device observation, distraction-event ingestion, metrics including per-task attribution, session history and detail, session summary page.
**Out (other specs):** detection logic (attention-monitoring), screen classification (screen-monitoring), analytics aggregation (analytics), calendar blocks (calendar), enforcement (web and Android), rooms (P4, `roomId`).

## 3. User Flows

1. **Setup** (`/focus`, optionally `?taskBlockId=` or `?taskId=`): **What are you working on?** — task picker (search to-do list, large-task items grouped by milestone when present (P3), "+ new task"); one task recommended; adding a second shows the hint "One task gives the most accurate proctoring"; pick the current task. Then name, category, intended activity (all pre-filled per BR-SES-19, editable), timer preset/custom, monitoring components (pre-filled from preferences), calibration profile selection → "Continue". A session without tasks is allowed ("Just focus").
2. **Pre-session** (`/focus/prepare`): if any camera component → calibration check/benchmark (attention-monitoring); if SCREEN → select the permitted SCREEN mode and check its readiness before the screen-share picker (FR-SCR-10); if phone camera → companion QR; then confirmation screen listing configuration → "I'm ready" → 10 s countdown → `POST /focus-sessions`.
3. **Active** (`/focus/session/[id]`): large timer, phase label, cycle `n / planned`, controls (pause/resume, +5/+10/+15, skip break, stop), monitoring status chips, live productivity, ambience controls, and the **session task panel** (collapsible side panel; bottom sheet on mobile):
   - **Working on:** selected tasks, current one highlighted; click another to make it current (`set-current-task`); "Add/remove tasks" (`set-tasks`, max 5); per-task live focus time; checkbox to mark done (BR-SES-21 prompt for the next task).
   - **Up next** (P3): next items of the same large task grouped by ordered stage, with "Focus on this".
   - **To-do:** items due today/overdue and top undated items; check off; "Focus on this" adds to selection.
   - **Quick add:** input that creates a task (BR-SES-23), with a toggle "Add to <large task>" when applicable. In P3 inheriting the current project also inherits its stage, if any; clearing the project clears both. Grouping never changes task IDs, session selection or productive-time attribution.
   - **Habits:** only habits due during the session (BR-TLS-11, FR-TLS-24), with progress `n / target`; checking one off updates it without leaving the session.
4. **Phase end:** host plays chime, shows OS notification if tab hidden, calls `advance`.
5. **Stop:** confirmation dialog; if completion ratio < 50% → ask optional reason → `end` → summary page.
6. **Summary** (`/focus/session/[id]/summary`): metrics (journey 5.1), goal progress (5.3), insights (5.4), next actions (5.5).
7. **Another device / tab:** shows a read-only "Session in progress" banner with remaining time; "Make this device the timer" calls `claim-host`.

## 4. Functional Requirements

| ID         | Requirement                                                                                                                                                                                                                                                                                                                                                                                      |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| FR-SES-01  | Start validates BR-SES-01, BR-SES-17, BR-SES-18, BR-MON-14, BR-MON-15; `intendedActivity` must be non-empty when `SCREEN` is selected; `taskBlockId` (optional) must be an owned `PLANNED` block whose task is selected; the block gets `focusSessionId`.                                                                                                                                        |
| FR-SES-01a | Task changes during a session via `PUT /focus-sessions/:id/tasks` and `POST /focus-sessions/:id/current-task` (BR-SES-20a/b), transactional with the session row lock, emitting `session:updated`. `FocusSessionTask` rows track `addedAt`/`removedAt`.                                                                                                                                          |
| FR-SES-01b | The web client builds the default name/intended activity/category client-side from the selected tasks using the shared function `buildSessionDefaults(tasks, largeTasks)` in `@fokuslah/shared/domain` (BR-SES-19); the server stores what the client sends.                                                                                                                                     |
| FR-SES-02  | Only one `ACTIVE` session per user (DB partial unique index); a concurrent start returns `409 SESSION_ALREADY_ACTIVE` with the active session id in `error.details`.                                                                                                                                                                                                                             |
| FR-SES-03  | Every command endpoint applies the state machine in BR-SES-02…12 inside a DB transaction with `SELECT … FOR UPDATE` on the session row, appends `focus_session_events`, updates denormalized state columns, and returns `FocusSessionStateSchema` including `serverTime`.                                                                                                                        |
| FR-SES-04  | After every state change the server emits `session:updated` to `user:{userId}` (and `room:{roomId}` subset in P4).                                                                                                                                                                                                                                                                               |
| FR-SES-05  | Host: the client that created the session is host (its socket id is registered via `session:host` on connect). Only the host may call `advance`, `auto-pause`, `auto-resume`, or post `VIOLATION` events. Non-host calls → `403 SESSION_NOT_HOST`. Any authenticated client of the owner may call `pause`, `resume`, `extend`, `skip-break`, `end`.                                              |
| FR-SES-06  | Heartbeat, host-lost, abandon and max-duration behavior per BR-SES-13…16, implemented by the `session-watchdog` job (every 30 s).                                                                                                                                                                                                                                                                |
| FR-SES-07  | Distraction ingestion: `POST /focus-sessions/:id/distractions` upserts a batch (≤ 100) by client-generated `id`. A `VIOLATION` may be created open (`endedAt = null`) and later closed by re-posting the same id with `endedAt` and `endReason`. Timestamps clamped (BR-GEN-02). Events for ended sessions are accepted for 5 min after `endedAt` (late flush) and trigger metric recomputation. |
| FR-SES-08  | Metrics are computed with `computeSessionMetrics` (BR-PRD-10) on end and on late distraction flushes; `GET /focus-sessions/:id` for an active session returns live metrics computed at request time.                                                                                                                                                                                             |
| FR-SES-09  | On end: DailyStat recompute, goal evaluation, per-task attribution and task block side-effects (BR-SES-22), notifications, `session:ended` event; P3 rebalance trigger if a large-task item gained productive time (BR-PLN-10).                                                                                                                                                                  |
| FR-SES-10  | History list filterable by `from`/`to` (local dates), `category`, `status`; sorted by `startedAt` desc; paginated.                                                                                                                                                                                                                                                                               |
| FR-SES-11  | The web host persists a minimal recovery record in `sessionStorage` (session id, open violations) so that a page reload resumes hosting and closes/re-sends open violations.                                                                                                                                                                                                                     |
| FR-SES-12  | The client never computes state transitions locally without the server response, except optimistic UI for pause/resume that is reconciled with the response.                                                                                                                                                                                                                                     |

## 5. Data

`FocusSession`, `FocusSessionEvent`, `FocusSessionTask`, `DistractionEvent`, `DailyStat`, `Task`, `TaskBlock` — [domain-model.md §3](../business/domain-model.md#3-focus-sessions-phase-1).

`FocusSessionStateSchema` (response of every command and of `session:updated`):

```ts
{
  id, name, category, intendedActivity,
  tasks: { taskId, title, largeTaskId, isCurrent, removed: boolean }[], currentTaskId, taskBlockId,
  status, currentPhase, currentCycle, plannedCycles,
  runState, pauseReason,
  phaseStartedAt, phasePlannedSeconds, phaseElapsedSeconds, runStateChangedAt,
  timerConfig, monitoringConfig, isMonitored, calibrationProfileId,
  hostConnected: boolean, isHost: boolean,   // isHost relative to the caller's connection
  startedAt, endedAt, endReason,
  liveMetrics: SessionMetrics,               // computed at serverTime, includes perTask
  serverTime
}
```

P2 pickup does not change FR-SES-05/07: the phone supplies eligible evidence, never a violation or automatic timer command. The desktop host uses the existing idempotent distraction endpoint; confirmed evidence overlapping an open camera-phone event updates the same logical episode without a second ID or losing its onset. Only confirmed episode metadata goes into normal server metrics, not raw pickup transitions. See [attention monitoring](./attention-monitoring.md).

## 6. API

| Method & path                           | Request                                                                      | Response                                                          | Errors                                                                                                                                                                                                                                       |
| --------------------------------------- | ---------------------------------------------------------------------------- | ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /focus-sessions`                  | `StartFocusSessionSchema` (incl. `taskIds`, `currentTaskId`, `taskBlockId?`) | `201 FocusSessionState`                                           | `SESSION_ALREADY_ACTIVE`, `SCREEN_EXTENSION_NOT_READY`, `MONITORING_CONSENT_REQUIRED`, `CALIBRATION_REQUIRED`, `CALIBRATION_PROFILE_SOURCE_MISMATCH`, `TASK_NOT_FOUND`, `SESSION_TASK_LIMIT`, `SESSION_TASK_INVALID`, `TASK_BLOCK_NOT_FOUND` |
| `PUT /focus-sessions/:id/tasks`         | `{ taskIds: uuid[], currentTaskId: uuid \| null }`                           | `FocusSessionState`                                               | `SESSION_INVALID_TRANSITION`, `SESSION_TASK_LIMIT`, `SESSION_TASK_INVALID`                                                                                                                                                                   |
| `POST /focus-sessions/:id/current-task` | `{ taskId }`                                                                 | `FocusSessionState`                                               | `SESSION_INVALID_TRANSITION`, `SESSION_TASK_INVALID`                                                                                                                                                                                         |
| `GET /focus-sessions/active`            | —                                                                            | `{ session: FocusSessionState \| null }`                          | —                                                                                                                                                                                                                                            |
| `GET /focus-sessions`                   | `FocusSessionListQuerySchema`                                                | `Paginated<FocusSessionListItem>`                                 | —                                                                                                                                                                                                                                            |
| `GET /focus-sessions/:id`               | —                                                                            | `FocusSessionDetailSchema` (state + metrics + distraction events) | `SESSION_NOT_FOUND`                                                                                                                                                                                                                          |
| `POST /focus-sessions/:id/pause`        | —                                                                            | `FocusSessionState`                                               | `SESSION_INVALID_TRANSITION`                                                                                                                                                                                                                 |
| `POST /focus-sessions/:id/resume`       | —                                                                            | 〃                                                                | `SESSION_INVALID_TRANSITION`, `SCREEN_EXTENSION_NOT_READY`, `MONITORING_CONSENT_REQUIRED`                                                                                                                                                    |
| `POST /focus-sessions/:id/auto-pause`   | `{ distractionEventId }`                                                     | 〃                                                                | 〃, `SESSION_NOT_HOST`                                                                                                                                                                                                                       |
| `POST /focus-sessions/:id/auto-resume`  | —                                                                            | 〃                                                                | 〃, `SESSION_NOT_HOST`                                                                                                                                                                                                                       |
| `POST /focus-sessions/:id/extend`       | `{ minutes: 5 \| 10 \| 15 }`                                                 | 〃                                                                | `SESSION_INVALID_TRANSITION`, `SESSION_EXTENSION_LIMIT`                                                                                                                                                                                      |
| `POST /focus-sessions/:id/skip-break`   | —                                                                            | 〃                                                                | `SESSION_INVALID_TRANSITION`                                                                                                                                                                                                                 |
| `POST /focus-sessions/:id/advance`      | `{ expectedPhase, expectedCycle }`                                           | 〃                                                                | `SESSION_INVALID_TRANSITION`, `SESSION_PHASE_NOT_DUE`, `SESSION_NOT_HOST`                                                                                                                                                                    |
| `POST /focus-sessions/:id/end`          | `{ abortReasonText? }`                                                       | 〃 (ended)                                                        | `SESSION_INVALID_TRANSITION`                                                                                                                                                                                                                 |
| `POST /focus-sessions/:id/claim-host`   | `{ connectionId }`                                                           | 〃                                                                | `SESSION_INVALID_TRANSITION`                                                                                                                                                                                                                 |
| `POST /focus-sessions/:id/distractions` | `UpsertDistractionEventsSchema`                                              | `{ accepted: number, metrics: SessionMetrics }`                   | `SESSION_NOT_FOUND`, `SESSION_NOT_HOST`, `VALIDATION_FAILED`                                                                                                                                                                                 |
| `GET /focus-sessions/:id/summary`       | —                                                                            | `SessionSummarySchema` (metrics + goal progress + insights)       | `SESSION_NOT_FOUND`, `SESSION_NOT_ENDED`                                                                                                                                                                                                     |

`expectedPhase`/`expectedCycle` on `advance` make the command idempotent: a duplicate advance for an already-advanced phase returns the current state with `200` instead of advancing twice.

Prepare and active views distinguish capture, enrichment opt-in, bound-mode heartbeat-only fallback and sensitive-page suppression. Suppression is neither a timer pause nor evidence of distraction; confirmed extension disconnect still requires explicit Resume.
The active page and supported interactive Mini/PiP expose the same Privacy Pause state and focused-window shortcut (FR-SCR-17); neither changes timer state.

An extension-bound SCREEN start or restart without a ready authenticated installation bound to the current host returns `409 SCREEN_EXTENSION_NOT_READY`. Apply BR-SCR-11 to every path that would restart the timer, including phase transitions. Publish the authoritative pause state to observers.

## 7. Realtime Events

| Event               | Direction | Payload schema                   | Notes                                                       |
| ------------------- | --------- | -------------------------------- | ----------------------------------------------------------- |
| `session:host`      | C→S       | `{ sessionId }`                  | Registers this socket as host if caller created/claimed it. |
| `session:heartbeat` | C→S       | `{ sessionId }`                  | Every 15 s from host.                                       |
| `session:updated`   | S→C       | `FocusSessionState`              | To `user:{id}`.                                             |
| `session:ended`     | S→C       | `{ sessionId, status, metrics }` | To `user:{id}`.                                             |

## 8. UI

- `/focus` setup form, `/focus/prepare`, `/focus/session/[id]`, `/focus/session/[id]/summary`, `/history` (list with filters, links to summaries).
- Timer display derives remaining time from server state + clock offset every animation frame/1 s; no drifting local counters.
- Keyboard shortcuts on active page: `Space` pause/resume, `E` extend +5, `S` skip break (when in break). Shown in a help tooltip.
- Required states: loading, no active session, active (focus/break/paused/auto-paused/host lost), ended, network offline banner (commands disabled, timer keeps displaying from last state).
- Charts on summary use Recharts (focus vs violation timeline bar). The summary lists per-task focus and productive time, tasks completed during the session, and tasks quick-added.
- Task panel data comes from `GET /tasks/panel?sessionId=` (productivity-tools FR-TLS-05a) and is invalidated on `session:updated` and task mutations.
- The due-habits section (FR-TLS-24) reuses the habits queries and check-in mutation; a check-in is optimistic and reconciled with the response.

## 9. Platform Notes

- **Extension (P1):** the signed-in popup launches the localized web `/focus` route. On desktop the web Focus flow owns session management; the verified blocked page keeps its existing redacted display. No popup timer, phase, pause/resume/stop or equivalent Options controls. On confirmed extension loss the existing host pause still applies; reconnect alone never resumes.
- **Android companion (P1 + P2 extras):** notification-shade status only, plus the camera companion screen while it is the session's hand camera (android-app.md FR-AND-12); the P2 extras add an optional home widget and status-refresh tile and, if separately cleared and enabled, bound-phone pickup evidence that never becomes host. Status-screen user commands remain as specified in [Android app](./android-app.md). **P5:** full host (foreground service timer); see android-app.md.

## 10. Acceptance Criteria

| ID        | Criterion                                                                                                                                                                                                                                                                                                                         |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-SES-01 | Starting a second session while one is active returns 409 `SESSION_ALREADY_ACTIVE`, including from another device.                                                                                                                                                                                                                |
| AC-SES-02 | Pause then resume after 60 s leaves `phaseElapsedSeconds` unchanged by the paused minute; remaining time is identical on two clients (±1 s).                                                                                                                                                                                      |
| AC-SES-03 | `advance` before the phase is due returns 409 `SESSION_PHASE_NOT_DUE`; a duplicate valid advance does not skip a phase.                                                                                                                                                                                                           |
| AC-SES-04 | With `plannedCycles = 2`, `cyclesBeforeLongBreak = 2`: phases are FOCUS → SHORT_BREAK → FOCUS → session COMPLETED (no long break after the last focus).                                                                                                                                                                           |
| AC-SES-05 | With `autoStartBreaks = false`, finishing a focus phase leaves the session `PAUSED/PHASE_BOUNDARY` in `SHORT_BREAK` and break time does not count until resumed.                                                                                                                                                                  |
| AC-SES-06 | Extending a focus phase by 15 four times is rejected on the fifth (`SESSION_EXTENSION_LIMIT`, > 60 min).                                                                                                                                                                                                                          |
| AC-SES-07 | Ending at 40% planned focus produces `ABORTED`; at 60% produces `COMPLETED`.                                                                                                                                                                                                                                                      |
| AC-SES-08 | Stopping heartbeats for 120 s while running yields `PAUSED/HOST_LOST` backdated to the last heartbeat and a `SESSION_HOST_LOST` notification.                                                                                                                                                                                     |
| AC-SES-09 | Posting the same distraction event id twice does not double count; closing an open violation updates metrics.                                                                                                                                                                                                                     |
| AC-SES-10 | Metrics for vectors V1–V9 equal the expected values via the API.                                                                                                                                                                                                                                                                  |
| AC-SES-11 | Ending a session updates `daily_stats` for its `localDate` and goal progress.                                                                                                                                                                                                                                                     |
| AC-SES-12 | Reloading the host tab during a running session resumes hosting without creating a new session.                                                                                                                                                                                                                                   |
| AC-SES-13 | Starting with 6 tasks → 400 `SESSION_TASK_LIMIT`; with a `DONE` or `DRAFT` task → 400 `SESSION_TASK_INVALID`; with tasks but no `currentTaskId` → 400.                                                                                                                                                                            |
| AC-SES-14 | Switching current task at 900 s of a 1500 s focus phase attributes 900 s / 600 s respectively; `tasks.productive_seconds_total` is incremented at end.                                                                                                                                                                            |
| AC-SES-15 | A session started from a task block and ended `COMPLETED` marks the block `DONE`; started with a block whose task is not selected → 400 `SESSION_TASK_INVALID`.                                                                                                                                                                   |
| AC-SES-16 | A task quick-added during a session has `createdInSessionId`, appears in `/tasks`, and is not selected automatically. In P3 it inherits the current task's chosen large task and stage (if any); clearing the parent clears both. Starting or completing the same task from a grouped list keeps its original ID and attribution. |
| AC-SES-17 | Marking the current task done keeps the session running and the client prompts for the next task (Playwright).                                                                                                                                                                                                                    |

## 11. Test Requirements

- Unit (shared): `computeSessionMetrics` with vectors V1–V9; remaining-time function; phase-advancement function (pure, in `packages/shared/src/domain/session-machine.ts`); `buildSessionDefaults`.
- API e2e: AC-SES-01…16 (use a controllable clock: inject `Clock` provider; tests set time).
- Playwright: full 1-cycle session with 1-minute focus (test-only config allowed via `E2E_SHORT_TIMERS=1` env flag that lowers min focus to 1 minute in test builds only), pause/resume, summary page.

The setup and re-share picker follow FR-SCR-19. On the session summary, render the Focus Timeline per FR-SCR-20 only for SCREEN sessions with observations; a fetch failure is not empty history.
