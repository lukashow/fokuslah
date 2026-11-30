# Feature Rules (Business Rules)

> **Authority:** The single source of truth for business behavior, state machines, calculations, limits, and invariants across Phases 1–5. Feature specs in `docs/features/` reference these rules by ID; they must not restate them differently.
>
> **Rule IDs** (`BR-<AREA>-<NN>`) are stable. Reference them in code comments only where the logic is non-obvious, and in test names (e.g. `it('BR-PRD-03 clips violations to focus time')`). Never renumber; deprecate instead.
>
> **Tunable constants** are listed in §13 and MUST be defined once in `packages/shared/src/constants/limits.ts`. Never hard-code these numbers elsewhere.

---

## 1. General (BR-GEN)

| ID | Rule |
|---|---|
| BR-GEN-01 | The server clock is authoritative for all session state transitions. Clients compute a clock offset from the `serverTime` field returned by session commands and the Socket.IO handshake, and send offset-corrected timestamps for client-observed events (violations, intercepts). |
| BR-GEN-02 | Client-supplied timestamps are clamped server-side to `[session.startedAt, min(now + 5 s, session.endedAt ?? ∞)]`. |
| BR-GEN-03 | All day/week/month boundaries are computed in the user's `timezone` preference. Weeks start on `weekStartsOn`. Months are calendar months. |
| BR-GEN-04 | Each focus session is attributed to a single `localDate`: the local date of `startedAt` in the user's timezone at start. Sessions are never split across days. |
| BR-GEN-05 | Every user-owned resource is accessible only by its owner (see `permissions.md`). |
| BR-GEN-06 | Features of a phase that is not yet released are hidden behind feature flags (`packages/shared/src/constants/feature-flags.ts`) and their endpoints return `404 FEATURE_DISABLED` when the flag is off. |

---

## 2. Productivity Calculation (BR-PRD)

| ID | Rule |
|---|---|
| BR-PRD-01 | **Focus intervals** = intervals where `phase = FOCUS` and `runState ∈ {RUNNING, AUTO_PAUSED}`. Manual pauses (`PAUSED`, any reason) and all break phases are excluded. |
| BR-PRD-02 | **Focus Time** (`focusSeconds`) = total length of focus intervals. Auto-paused time **is included** so distraction cannot be hidden by auto-pause. |
| BR-PRD-03 | **Violation Time** (`violationSeconds`) = length of the **union** of all `VIOLATION` intervals (any source), each clipped to focus intervals. Overlapping violations are counted once. Open violations are clipped at the computation time (live) or session end (final). Intercepts never contribute. |
| BR-PRD-04 | **Productive Time** = Focus Time − Violation Time (never negative). |
| BR-PRD-05 | **Productivity %** = `round(productive / focus × 1000) / 10` (one decimal). `null` when Focus Time = 0. |
| BR-PRD-06 | **Unmonitored sessions** have Violation Time 0 (Productive Time = Focus Time) and are flagged `isMonitored = false` in all outputs. |
| BR-PRD-07 | **Planned Focus Time** = Σ planned focus-phase lengths for phases that started, plus planned lengths of not-yet-started remaining cycles, plus extensions. |
| BR-PRD-08 | **Time to first distraction** = Focus Time elapsed before the `startedAt` of the earliest violation; `null` if none. |
| BR-PRD-09 | `violationCount` counts `VIOLATION` events; `recoveryCount` counts violations with `endReason ∈ {RECOVERED, ACKNOWLEDGED}`; `interceptCount` counts `INTERCEPT` events. |
| BR-PRD-10 | The calculation is implemented once as a pure function in `packages/shared/src/domain/productivity.ts` (`computeSessionMetrics(events, distractions, now)`), used by the API (authoritative) and the web client (live preview). The Android app ports it in Kotlin and MUST pass the same test vectors (§2.1). |
| BR-PRD-11 | **Per-task attribution:** at every instant of a focus interval, time belongs to the session's current task at that instant (from `STARTED` payload and `CURRENT_TASK_CHANGED` events). Each task's focus time and violation time are computed by clipping to the intervals where it was current; productive = focus − violation per task. Sessions without tasks have an empty `perTask`. The sum over tasks equals the session totals. |

### 2.1 Test Vectors (mandatory in both TS and Kotlin tests)

Stored as JSON at `packages/shared/src/domain/__fixtures__/productivity-vectors.json`. Times are seconds from session start; one focus phase of 1500 s planned unless stated.

| # | Timeline | focus | violation | productive | % |
|---|---|---|---|---|---|
| V1 | Focus runs 0–1500, no violations | 1500 | 0 | 1500 | 100.0 |
| V2 | Violation 600–720, no auto-pause | 1500 | 120 | 1380 | 92.0 |
| V3 | Violation 600–720 (grace 10 s → auto-pause 610–720, auto-resume 720); timer counts 0–610 and 720–1610 | 1610 | 120 | 1490 | 92.5 |
| V4 | Manual pause 300–600, focus otherwise running until 1800 | 1500 | 0 | 1500 | 100.0 |
| V5 | FACE_ABSENT 100–160 and PHONE_IN_HAND 130–190 (overlap) | 1500 | 90 | 1410 | 94.0 |
| V6 | Violation 1550–1600 during the following short break | 1500 | 0 | 1500 | 100.0 |
| V7 | Violation 250–400, manual pause 300–500, focus ends 1700 | 1500 | 50 | 1450 | 96.7 |
| V8 | Session ended at 0 s focus | 0 | 0 | 0 | null |
| V9 | Tasks A and B; A current 0–900, B current 900–1500; violation 800–1000 | 1500 (A 900, B 600) | 200 (A 100, B 100) | 1300 (A 800, B 500) | 86.7 |

> V3 explained: the timer runs 1500 s in total (0–610 and 720–1610). The 110 s auto-pause is included in Focus Time (BR-PRD-02), so Focus Time = 1610. The violation (600–720, grace included per BR-MON-02) is 120 s. Productive = 1490; 1490 / 1610 = 92.546 → 92.5.
>
> V7 explained: the violation is closed at 300 by the manual pause (BR-SES-02), so only 250–300 counts.
>
> The JSON fixture MUST encode exactly these timelines and expected values.

---

## 3. Focus Session Lifecycle (BR-SES)

### 3.1 State

`status ∈ {ACTIVE, COMPLETED, ABORTED}`; while `ACTIVE`: `currentPhase ∈ {FOCUS, SHORT_BREAK, LONG_BREAK}`, `runState ∈ {RUNNING, PAUSED, AUTO_PAUSED}`, `pauseReason ∈ {USER, PHASE_BOUNDARY, HOST_LOST, EXTENSION_DISCONNECTED}` when `PAUSED`.

Remaining time of current phase (all clients compute identically):

```text
elapsed   = phaseElapsedSeconds + (runState == RUNNING ? now - runStateChangedAt : 0)
remaining = max(0, phasePlannedSeconds - elapsed)
```

### 3.2 Commands

| ID | Command | Allowed when | Effect | Events |
|---|---|---|---|---|
| BR-SES-01 | `start` | User has no `ACTIVE` session; email verified; consents present for selected components; task selection valid (BR-SES-18); SCREEN requires BR-SCR-10 | Create session: `FOCUS`, cycle 1, `RUNNING` | `STARTED` (payload includes `taskIds`, `currentTaskId`), `PHASE_STARTED` |
| BR-SES-02 | `pause` | `RUNNING` or `AUTO_PAUSED` (any phase) | `PAUSED/USER`; closes open violations with `SESSION_PAUSED` | `PAUSED` |
| BR-SES-03 | `resume` | `PAUSED`; SCREEN readiness per BR-SCR-11 | `RUNNING`. If `pauseReason = PHASE_BOUNDARY`, the pending phase starts now. | `RESUMED` (+`PHASE_STARTED`) |
| BR-SES-04 | `auto-pause` | `FOCUS` + `RUNNING` + `autoPauseOnViolation` + an open violation id supplied | `AUTO_PAUSED` | `AUTO_PAUSED` |
| BR-SES-05 | `auto-resume` | `AUTO_PAUSED` and no open violations | `RUNNING` | `AUTO_RESUMED` |
| BR-SES-06 | `extend {minutes}` | `FOCUS` phase (any run state); `minutes ∈ {5,10,15}`; total extension of this phase ≤ 60 | `phasePlannedSeconds += minutes×60` | `PHASE_EXTENDED` |
| BR-SES-07 | `skip-break` | `SHORT_BREAK` or `LONG_BREAK` | Next `FOCUS` starts immediately, `RUNNING`, cycle+1 | `BREAK_SKIPPED`, `PHASE_STARTED` |
| BR-SES-08 | `advance` | Host only; `remaining ≤ 3 s` | See §3.3 | `PHASE_STARTED` or `ENDED` |
| BR-SES-09 | `end {abortReasonText?}` | `ACTIVE` | See §3.4 | `ENDED` |
| BR-SES-10 | `claim-host` | `ACTIVE`; caller is a WEB (P1) or ANDROID (P5) client of the owner | Replaces `hostConnectionId` | `HOST_CHANGED` |
| BR-SES-20a | `set-tasks {taskIds, currentTaskId}` | `ACTIVE`; selection valid (BR-SES-18) | Replaces the selection; removed tasks keep attributed time (`removedAt` set) | `TASKS_CHANGED` (+`CURRENT_TASK_CHANGED` if changed) |
| BR-SES-20b | `set-current-task {taskId}` | `ACTIVE`; `taskId` in current selection | Changes the current task | `CURRENT_TASK_CHANGED` |

For an active SCREEN session, BR-SCR-11 takes precedence over ordinary phase transitions. While paused for `EXTENSION_DISCONNECTED`, skip-break, phase advance, auto-resume and reconnect must not restart the timer. Only explicit Resume after readiness is restored can restart it; End remains available.

Any command not allowed in the current state → `409 SESSION_INVALID_TRANSITION`. Commands on another user's session → `404 SESSION_NOT_FOUND`.

### 3.3 Phase Advancement (BR-SES-11)

1. Ending a `FOCUS` phase:
   - If `currentCycle = plannedCycles` → end session (`COMPLETED`, `PLANNED_CYCLES_DONE`).
   - Else next phase = `LONG_BREAK` if `currentCycle % cyclesBeforeLongBreak = 0`, otherwise `SHORT_BREAK`.
   - If `autoStartBreaks` → break starts `RUNNING`; else `PAUSED/PHASE_BOUNDARY`.
2. Ending a break: `currentCycle += 1`, phase `FOCUS`; if `autoStartFocus` → `RUNNING`; else `PAUSED/PHASE_BOUNDARY`.
3. Open violations are closed with `PHASE_ENDED`.

### 3.4 Ending (BR-SES-12)

- `completionRatio = focusSeconds / plannedFocusSeconds`.
- User `end` with `completionRatio ≥ 0.5` → `COMPLETED` (`USER_STOPPED`); `< 0.5` → `ABORTED` (`USER_STOPPED`); the client prompts for an optional `abortReasonText` before calling `end` when the ratio is below 0.5.
- On end: close open violations (`SESSION_ENDED`), compute and persist `metrics`, recompute `DailyStat` for `localDate`, evaluate goals (BR-GOAL), streaks/achievements (P4), and emit `session:ended`.

### 3.5 Host & Liveness

| ID | Rule |
|---|---|
| BR-SES-13 | Exactly one host connection per active session. The host sends `session:heartbeat` every 15 s. |
| BR-SES-14 | If `RUNNING`/`AUTO_PAUSED` and no heartbeat for 120 s, the server applies `PAUSED/HOST_LOST` **backdated to `lastHeartbeatAt`**. The user must resume manually. |
| BR-SES-15 | A session `ACTIVE` with no heartbeat and no command for 6 h is ended by the system with `endReason = ABANDONED` (status by BR-SES-12 ratio). |
| BR-SES-16 | Maximum session wall-clock duration is 12 h; at 12 h the system ends it (`ABANDONED`). |

### 3.6 Configuration Limits (BR-SES-17)

| Field | Min | Max | Default |
|---|---|---|---|
| focusMinutes | 5 | 180 | 25 |
| shortBreakMinutes | 1 | 30 | 5 |
| longBreakMinutes | 5 | 60 | 15 |
| cyclesBeforeLongBreak | 2 | 8 | 4 |
| plannedCycles | 1 | 12 | 4 |

Presets: `CLASSIC` = 25/5/15, long every 4; `EXTENDED` = 50/10/30, long every 2. Pre-session countdown: 10 s, client-only (the `start` command is sent when the countdown finishes).

### 3.7 Session Tasks

| ID | Rule |
|---|---|
| BR-SES-18 | A session selects 0–5 tasks. Each must be owned, not `DRAFT`, not `DONE`. If ≥ 1 task is selected, `currentTaskId` is required and must be one of them. If started from a task block (`taskBlockId`), the block's task must be selected and is the default current task. Selecting more than one task is allowed; the client shows a "single task gives more accurate proctoring" hint. |
| BR-SES-19 | Defaults (editable before start): `name` = current task title (truncated to 100); `intendedActivity` = for each selected task `"<task title>"` plus, for large-task items, `" — <large task title>: <first 5 topics>"`, joined by `"; "`, truncated to 500; `category` = the large task's `sessionCategory` if the current task has one, else the user's default. |
| BR-SES-20 | Changing tasks during a session uses `set-tasks` / `set-current-task` (§3.2). Any client of the owner may send them. Time attribution follows BR-PRD-11. |
| BR-SES-21 | Marking the current task `DONE` during a session does not end the session or change the current task automatically; the client prompts the user to pick the next task (default: next selected not-done task, else the next item of the same large task, else none) and sends `set-tasks`. |
| BR-SES-22 | At session end, `FocusSessionTask.focusSeconds/productiveSeconds` are written from `metrics.perTask` and each task's `productiveSecondsTotal` is incremented. A session started from a task block marks that block `DONE` when the session ends `COMPLETED`. |
| BR-SES-23 | Tasks quick-added from the session task panel are normal `TODO` tasks with `createdInSessionId`; by default they inherit `largeTaskId` of the current task (user can untick). They are not added to the session selection unless the user chooses "Focus on this". |
| BR-SES-24 | Screen relevance (BR-SCR-08) is evaluated against all selected tasks; content relevant to any selected task is `RELEVANT`. |

---

## 4. Attention Monitoring & Violations (BR-MON)

| ID | Rule |
|---|---|
| BR-MON-01 | Monitoring runs only during focus intervals (BR-PRD-01). It is suspended during breaks and manual pauses. |
| BR-MON-02 | A **condition** starts at onset time `t0`. It becomes a **violation** when it persists for `violationGraceSeconds` (default 10). The violation's `startedAt = t0` (grace time is included). Conditions shorter than the grace period are discarded and never sent. |
| BR-MON-03 | Each source is tracked independently; concurrent sources create separate events. Precedence to avoid double counting from the same root cause: `FACE_ABSENT` suppresses `HEAD_OUT_OF_RANGE` and `GAZE_OUT_OF_RANGE`; `HEAD_OUT_OF_RANGE` suppresses `GAZE_OUT_OF_RANGE`. |
| BR-MON-04 | A violation ends `RECOVERED` at the moment the condition first cleared, once it has stayed clear for 2 s; or `ACKNOWLEDGED` when the user presses "I'm back" (if the condition still holds, a new onset starts at acknowledgment time). |
| BR-MON-05 | On confirmation: play the alert sound (if `SOUND` alert enabled), show the focus overlay (if `OVERLAY` enabled), and, if `autoPauseOnViolation`, send `auto-pause`. Repeat the sound every 30 s while open, at most 3 repeats. |
| BR-MON-06 | `auto-resume` is sent when **all** open violations have ended. |
| BR-MON-07 | **FACE_ABSENT:** `FACE` enabled; no face detected in ≥ 70% of processed frames over a sliding 2 s window. |
| BR-MON-08 | **HEAD_OUT_OF_RANGE:** `FACE` enabled; face present; yaw or pitch outside calibrated `headBounds` expanded by 5°. |
| BR-MON-09 | **GAZE_OUT_OF_RANGE:** `GAZE` enabled; face present and head in range; estimated gaze outside calibrated `gazeBounds` expanded by 10% of the bound span. |
| BR-MON-10 | **PHONE_IN_HAND:** `HAND` enabled; a phone object detected with score ≥ 0.5 or hand classifier returns `PHONE`. |
| BR-MON-11 | **HAND_IDLE:** `HAND` enabled; classifier returns `IDLE` (or no hands) continuously for `handIdleThresholdSeconds` (default 120; this threshold replaces the grace period). Suppressed while `GAZE` is enabled and gaze is in range (reading is legitimate work). |
| BR-MON-12 | **MOBILE_DISCONNECTED (P2):** `MOBILE_PRESENCE` enabled; the paired Android device has not been present or has not acknowledged an active lockdown for 60 s (threshold replaces grace). |
| BR-MON-13 | **DISTRACTING_SITE (P1):** during a consented SCREEN focus interval the bound extension reports an active-tab domain matching a `DistractionTarget` of type `DOMAIN`; normal grace applies; ends when the active tab domain no longer matches. |
| BR-MON-14 | Monitoring components require prior consent: `monitoringConsentAt` for FACE/GAZE/HAND, `screenConsentAt` for SCREEN. `start` without consent → `422 MONITORING_CONSENT_REQUIRED`. |
| BR-MON-15 | Webcam-based FACE/GAZE/HAND require a `calibrationProfileId` whose `algorithmVersion` equals the current engine version; otherwise `422 CALIBRATION_REQUIRED`. Phone-camera HAND uses a profile's `handSamples` captured on the phone, or default thresholds if absent. |
| BR-MON-16 | A calibration profile is considered **stale** if the camera label differs from `deviceLabel` or `lastValidatedAt` is older than 14 days; the client then runs a benchmark (BR-MON-17) before starting. |
| BR-MON-17 | **Benchmark:** 15 s of normal work; pass if no condition other than intentional is detected for > 20% of the benchmark time. Failing prompts recalibration of the failing component only. |

---

## 5. Screen Monitoring (BR-SCR)

| ID | Rule |
|---|---|
| BR-SCR-01 | During eligible SCREEN focus intervals take a fresh baseline, then dispatch on debounced significant local change or the maximum eligible-time heartbeat. Coalesce triggers: one in flight, no backlog or catch-up burst. Initial evaluation defaults in §13. Model unavailable/slow → visible heartbeat-only fallback. Check privacy, binding, share, consent, quota and backoff before dispatch; recheck eligibility on results. |
| BR-SCR-02 | Frame preprocessing on the client: downscale so the longest side ≤ 1024 px, JPEG quality 0.6, max 400 KB after encoding. Frames are kept in memory only and discarded after upload. |
| BR-SCR-03 | A result **qualifies as irrelevant** when `relevance = IRRELEVANT` and `confidence ≥ 0.7`. |
| BR-SCR-04 | The `SCREEN_IRRELEVANT` condition onset is the `checkedAt` of the first qualifying result; it becomes a violation upon the **second consecutive** qualifying result (this replaces the grace period). After the first qualifying result schedule one expedited, newly sampled check even on an unchanged screen. Only a distinct successful server observation counts; retries, cache hits, tab events and duplicate/late results never advance the streak. No rolling retry loop; BR-SCR-12 applies. |
| BR-SCR-05 | The violation ends `RECOVERED` at the `checkedAt` of the first `RELEVANT` result. `UNCERTAIN` or low-confidence results neither start nor end a violation. |
| BR-SCR-06 | After 3 consecutive failed checks (network/provider error), the screen monitor enters `DEGRADED` and produces no violations until a check succeeds. |
| BR-SCR-07 | When the daily `SCREEN_CHECK` quota is exhausted, the API returns `429 AI_QUOTA_EXCEEDED`; the client stops screen checks for the rest of the local day and notifies the user once. |
| BR-SCR-08 | The classification prompt includes the user's `DistractionTarget` list, the session's `intendedActivity`, and the selected tasks (title, large task title, up to 10 topics; current task marked). Content relevant to **any** selected task is `RELEVANT` (BR-SES-24). The prompt never includes the user's email, name, task notes, document text, or other sessions. |
| BR-SCR-09 | When the extension reports the active tab domain and it is in the web allowlist and unchanged since the last `RELEVANT` result, the client MAY skip an ordinary change-triggered check, never a due fresh confirmation or heartbeat. Neither overrides privacy, quota or session eligibility. |
| BR-SCR-10 | Only desktop sessions selecting SCREEN require a ready extension bound to the host browser installation. Before opening the picker, uploading or creating a session, check presence, permission, exclusive use and absence of a rules error. Offer retry or explicit deselection. Verify authenticated installation readiness server-side at start. |
| BR-SCR-11 | On server-confirmed loss of the last authenticated socket of the bound installation in an active SCREEN session, pause once at detection time. From RUNNING (including breaks) or AUTO_PAUSED enter PAUSED/EXTENSION_DISCONNECTED; preserve an existing PAUSED reason. Freeze remaining time, close genuine open violations with SESSION_PAUSED, suspend checks/uploads, discard stale tab evidence and ignore late results. The gap earns no focus or productive time; loss creates no violation, intercept or recovery. No user-pause unlock. Reconnect alone never restarts the timer. Reject transitions that restart it without fresh host-bound readiness; explicit Resume requires consent and a live share (reacquire if needed). End remains available. Native share loss alone follows the screen feature's resume-sharing flow. |
| BR-SCR-12 | A bounded session/host/share-scoped worker-RAM cache may suppress an ordinary call only. A hit creates no ScreenCheck, quota use, violation, recovery or accounting event. Only privacy-reviewed non-reconstructible hashes; cached embeddings require separate privacy review. Otherwise disable caching. Never cache frames, RGB signatures, thumbnails or reversible encodings; do not transmit or persist derivatives. Invalidate on task/prompt/target/config, tab/privacy or share-generation change. Purge on end, logout, consent revocation, pause/disconnect, share loss or host handoff; discard pending evidence. |
| BR-SCR-13 | Only separately versioned opt-in permits transient browser enrichment for one fresh, eligible check. Match bound owner, host, current tab generation and shared surface; omit on uncertain match/freshness. Permit registrable domain, allowlisted route template, categorical page type and a bounded redacted title from an audited supported-site template. Omit uncertain titles; never body, raw URL/path/query/fragment, identifiers, secrets or user/document names. No broadcast, history, logs or persistence. No enrichment on cache hits. |
| BR-SCR-14 | Before sampling or injection, exclude private/incognito, internal/extension, sign-in/SSO/recovery, financial/payment, password-manager and user-marked private pages. Unknown eligibility fails closed, even when enrichment is off. On exclusion stop sampling, hashing, uploading, domain disclosure, enrichment and banners; invalidate pending evidence, no session pause, new violation or recovery credit. Resume with a fresh baseline when eligible. Unsupported pages get no enrichment or injection. A browser signal is not proof about unrelated native windows. |

---

## 6. Goals (BR-GOAL)

| ID | Rule |
|---|---|
| BR-GOAL-01 | Goal progress counts **Productive Time** of all ended sessions (`COMPLETED` and `ABORTED`) whose `localDate` falls in the period, plus the live productive time of the active session for display only. |
| BR-GOAL-02 | Periods: DAILY = local date; WEEKLY = week containing the date starting on `weekStartsOn`; MONTHLY = calendar month. |
| BR-GOAL-03 | **On track:** DAILY → `progress / target ≥` fraction of the local window 08:00–22:00 already elapsed (0 before 08:00, 1 after 22:00). WEEKLY/MONTHLY → `progress / target ≥ elapsedDays / totalDays` (today counts as elapsed). |
| BR-GOAL-04 | Progress is re-evaluated at every session end and every focus-phase end. When progress first reaches the target for a period, create a `GoalAchievement` (unique) and a `GOAL_ACHIEVED` notification. |
| BR-GOAL-05 | Changing a target takes effect immediately for the current period. If the new target is already met, the achievement is created immediately. Achievements are never revoked. |
| BR-GOAL-06 | Deleting a goal is allowed; Daily Accountability (web P1, Android P2) is automatically disabled when the DAILY goal is deleted. |

---

## 7. Productivity Tools (BR-TLS)

| ID | Rule |
|---|---|
| BR-TLS-01 | Tasks are ordered by `sortOrder` ascending. New tasks get `max(sortOrder) + 1000`. Reordering rewrites `sortOrder` for the affected list in steps of 1000. |
| BR-TLS-02 | Setting status `DONE` sets `completedAt`; leaving `DONE` clears it. |
| BR-TLS-03 | `DRAFT` tasks are excluded from the to-do list, cannot be selected for sessions or task blocks, and are created only by large-task analysis (P3). |
| BR-TLS-04 | **Habit streak:** DAILY → consecutive local days with a check-in ending today or yesterday; WEEKLY → consecutive weeks (by `weekStartsOn`) with ≥ `timesPerWeek` check-ins, where the current incomplete week does not break the streak. |
| BR-TLS-05 | Hydration reminders are generated client-side only, every `intervalMinutes` within `activeFrom`–`activeTo` local time (and only during an active session if `onlyDuringSessions`). They never interrupt a confirmed-violation overlay. |
| BR-TLS-06 | YouTube background URLs are accepted only from hosts `youtube.com`, `www.youtube.com`, `m.youtube.com`, `youtu.be`. Only the 11-character video id is stored. Playback uses `https://www.youtube-nocookie.com/embed/{id}` muted, looped, without controls. |
| BR-TLS-07 | The dashboard countdown widget shows up to 3 nearest future items among countdown calendar events and (P3) deadlines of large tasks in `REVIEW` or `SCHEDULED`. |
| BR-TLS-08 | Habit check-ins cannot be created for a future local date or for dates older than 7 days. |

---

## 7a. Calendar & Time Planning (BR-CAL, Phase 1)

All scheduling logic is deterministic and implemented as pure functions in `apps/api/src/modules/calendar/scheduling/` (no Nest/DB imports), unit-tested with the constants in §13.

| ID | Rule |
|---|---|
| BR-CAL-01 | Recurring times (availability windows, fixed blocks, flexible windows) are local times in the user's timezone, expanded per local date. A window with `endTime ≤ startTime` ends on the next day and belongs to the weekday it starts on. DST: a non-existent local time shifts forward to the first valid instant; an ambiguous time uses its first occurrence. `effectiveFrom/To` (inclusive) limit the dates an item applies to. |
| BR-CAL-02 | If the user has no availability windows, `DEFAULT_AVAILABILITY` applies: every day 08:00–22:00, not preferred. The UI labels it "Default — customize". |
| BR-CAL-03 | **Busy time** = fixed block occurrences ∪ busy calendar events ∪ placed flexible occurrences ∪ `PLANNED` task blocks. **Free focus time** = availability occurrences − busy time − the past. When computing free time *for* a given task's scheduling, that task's own unlocked `AUTO` blocks being replaced are excluded from busy time. |
| BR-CAL-04 | Task blocks: 15–240 min, 15-min aligned. `PLANNED` task blocks of a user never overlap each other (`409 TASK_BLOCK_OVERLAP`). `USER` blocks may lie outside free focus time (stored with `outsideAvailability = true`, shown with a warning); `AUTO` blocks never do. A block may be created only for an owned, non-DRAFT, non-DONE task. Moving/resizing an `AUTO` block sets `isLocked = true`. |
| BR-CAL-05 | User-placed flexible occurrences must lie in their week, have exactly `durationMinutes`, and must not overlap fixed blocks, busy events, or `PLANNED` task blocks (`409 CALENDAR_SLOT_CONFLICT`). They may overlap availability windows (that time simply stops being free). |
| BR-CAL-06 | **Flexible auto-placement** for each unplaced occurrence of an active flexible block in the current and next week: candidate days = `allowedWeekdays` in that week, today or later, ordered by (occurrences of this block already on that day ↑, date ↑); on a day, candidate starts are 15-min steps within `[windowStart, windowEnd − duration]` (and after now) that do not overlap fixed blocks, busy events, task blocks, or other placements; prefer slots fully **outside** availability windows, then in non-preferred availability, then in preferred availability; among equals choose the **latest** start. The first day with a valid slot wins. If none, the occurrence stays unplaced with warning `FLEXIBLE_UNPLACED`. |
| BR-CAL-07 | Auto-placement re-runs (debounced 60 s per user) after any change to availability, fixed blocks, busy events, flexible blocks, placements, or task blocks. Only `AUTO` placements that now conflict, and unplaced ones, are (re)placed; `USER` placements are never moved — a conflict is flagged `hasConflict = true`. A daily job creates placements for the next week. |
| BR-CAL-08 | Task block status: `DONE` when a session started from it ends `COMPLETED` (BR-SES-22) or when the user marks it done; `CANCELLED` when its task becomes `DONE` or is deleted (future blocks only) or the user cancels it; `PLANNED` blocks whose `endsAt` is more than 60 min in the past become `MISSED` (job every 15 min). |
| BR-CAL-09 | Calendar range queries are limited to 62 days. Day and week views use the user's `weekStartsOn`; the month view shows 6 full weeks. |

---

## 7b. Planner (BR-PLN, Phase 3)

| ID | Rule |
|---|---|
| BR-PLN-01 | **Analysis** (`LARGE_TASK_ANALYSIS` job) input: title, type, description, constraints, topics, and extracted document text (truncated per architecture/ai.md). Output (`LargeTaskAnalysisSchema`): `deadline { found, at?, quote?, documentId?, confidence }`, `topics[]` (≤ 30), `items[]` 3–40 with `title` (≤ 200), `description?` (≤ 1000), `estimatedMinutes` (5–600), `priority`, `order`. Items are stored as `DRAFT` tasks with `source = AI`. The large task moves to `REVIEW`. |
| BR-PLN-02 | **Deadline precedence:** a deadline entered by the user (`USER`) is kept; if the AI found a different date, the review screen shows hint `DEADLINE_MISMATCH` with the quote. Otherwise an AI-found deadline with `confidence ≥ 0.6` becomes `EXTRACTED` (with evidence). Otherwise the system computes a `SUGGESTED` deadline (BR-PLN-03). Every deadline requires explicit user confirmation (`deadlineConfirmedAt`). |
| BR-PLN-03 | **Suggested deadline:** the smallest local date D (D > startDate) such that the free focus capacity (BR-PLN-06, considering existing planned blocks and the daily cap) within the work window ending at D (BR-PLN-05) ≥ `1.25 ×` total remaining estimate; deadline = D at 23:59 local. If no such D within 180 days, no suggestion is made and warning `DEADLINE_NOT_FEASIBLE` is shown; the user must enter a date. |
| BR-PLN-04 | Scheduling (`POST /large-tasks/:id/schedule`) requires a confirmed deadline in the future and ≥ 1 accepted (non-DRAFT) item with `estimatedMinutes`. Accepting items converts selected `DRAFT` items to `TODO` and deletes unselected drafts. |
| BR-PLN-05 | **Work window:** `start = max(startDate 00:00, now)`, span = whole days from start date to deadline date; buffer days = 0 if span < 3 else `min(3, ceil(span × 0.1))`; `end = min(deadlineAt, end of (deadline date − buffer days))`. Blocks are only created inside the work window. |
| BR-PLN-06 | **Remaining work:** an item's remaining minutes = 0 if `DONE`, else `max(0, estimatedMinutes − floor(productiveSecondsTotal / 60) − minutes of its future PLANNED locked blocks)`. Daily capacity for day d = `min(free focus minutes on d inside the work window, maxDailyPlannedMinutes − minutes of PLANNED task blocks already on d)`, floored to 15. |
| BR-PLN-07 | **Even spreading:** let R = total remaining minutes and C = Σ capacity. Daily target `t_d = floor15(R × cap_d / C)` (capped at `cap_d`); distribute the rounding remainder in 15-min steps to days with spare capacity, **latest first**. Walk days in ascending order and fill each day's target with items in `orderInLargeTask` order (an item may span several blocks and days; item k+1 is only allocated after item k is fully allocated). Blocks are ≤ `preferredBlockMinutes`, ≥ 25 min (except an item's final remainder, rounded up to 15), separated by ≥ `minGapMinutes`, placed in preferred availability first, then earliest start. |
| BR-PLN-08 | **Infeasible plans:** if C < R, allocate what fits (in item order) and store warning `OVERLOADED { unscheduledMinutes, suggestedDeadline? }` with suggestion codes `ADD_AVAILABILITY`, `MOVE_DEADLINE`, `REDUCE_SCOPE`, `REDUCE_FLEXIBLE_TIME`. The user may accept anyway. |
| BR-PLN-09 | **Multiple large tasks:** scheduling one large task uses only capacity left by other `PLANNED` blocks. A **rebalance** deletes all unlocked future `AUTO` blocks of all `SCHEDULED` large tasks (except blocks starting within the next 60 min) and re-allocates large tasks in order (`deadlineAt` ↑, `importance` ↓, `createdAt` ↑), each with BR-PLN-05…08 on the remaining capacity. |
| BR-PLN-10 | **Rebalance triggers** (debounced 60 s per user): nightly at 03:00 local; a block becoming `MISSED`; changes to availability, fixed blocks, busy events, flexible blocks/placements, or locked blocks; item estimate/order/status changes; deadline changes; manual "Rebalance" button. `SCHEDULE_UPDATED` is notified at most once per local day and only if a block within the next 7 days moved. |
| BR-PLN-11 | A large task becomes `COMPLETED` automatically when all its items are `DONE` (its future blocks become `CANCELLED`). Archiving cancels future `PLANNED` blocks and keeps items. |
| BR-PLN-12 | Re-analysis is allowed in `REVIEW` or `SCHEDULED`; it replaces `DRAFT` items only (accepted items are kept and sent to the model as "already planned") and consumes quota. |
| BR-PLN-13 | After the deadline passes with remaining work, the large task stays `SCHEDULED` with warning `DEADLINE_PASSED`; no `AUTO` blocks are created after the deadline. |
| BR-PLN-14 | **Progress:** `itemsDone / itemsTotal`, `productiveMinutes` vs `estimatedTotalMinutes`, and **on track** ⇔ minutes of `DONE` blocks + productive minutes outside blocks ≥ minutes of blocks scheduled up to now (all items considered). |

---

## 8. Enforcement (BR-ENF, browser P1 / Android P2)

| ID | Rule |
|---|---|
| BR-ENF-01 | **Focus lock** is active ⇔ `focusModeEnabled` ∧ the user has an `ACTIVE` focus session (any phase or run state) ∧ no active temporary or emergency unlock. |
| BR-ENF-02 | **Daily lock** is active ⇔ `dailyAccountabilityEnabled` ∧ a DAILY goal exists ∧ today's persisted progress < target ∧ no active emergency unlock. It re-arms at local midnight. |
| BR-ENF-03 | **Web blocked set:** Focus lock + `BLOCKLIST` → domains of `DistractionTarget` with `blockInFocusMode`; Focus lock + `ALLOWLIST` → all domains except the web allowlist and always-allowed origins (Fokuslah! web/API origins, browser-internal and extension pages); Daily lock → domains with `blockUntilDailyGoal`. When both locks apply, the union is blocked. |
| BR-ENF-04 | A domain rule matches the domain and all its subdomains. Only top-level navigations (main frame) are blocked. |
| BR-ENF-05 | **Android allowed set:** Focus lock (`androidFocusEnabled`) → system-critical ∪ apps with `allowDuringFocus`; Daily lock (`androidDailyEnabled`) → system-critical ∪ apps with `allowBeforeDailyGoal`; both → intersection plus system-critical. |
| BR-ENF-06 | System-critical apps (preset `ANDROID_SYSTEM_CRITICAL` ∪ the device's default dialer, SMS, launcher, settings, input methods, and Fokuslah!) are never blocked. |
| BR-ENF-07 | **Temporary unlock:** allowed only while the session is `PAUSED/USER` or in a break; duration 1–15 min; releases the focus lock only; ends at the earliest of expiry, `resume`, or next focus-phase start. |
| BR-ENF-08 | **Emergency unlock:** allowed any time; requires typing the localized confirmation phrase; lasts 5 min; releases all locks; max 3 per local day; sets `hadOverride = true` on the active session; writes an audit log. |
| BR-ENF-09 | The `EnforcementState` has a monotonically increasing `version` and a `validUntil`. Clients apply only newer versions. Focus-lock states expire after 15 min unless refreshed (server refreshes every 5 min while the session is active); daily-lock states are valid until next local midnight. Expired state ⇒ unlock. |
| BR-ENF-10 | Enforcing clients acknowledge each state within 10 s (`enforcement:ack`). If an Android device with `MOBILE_PRESENCE`/lockdown enabled does not acknowledge, the host shows a warning with the manual lockdown QR (`ANDROID_LOCKDOWN` pairing code). |
| BR-ENF-11 | Notification suppression applies only under focus lock: notifications from apps outside the focus allowed set are cancelled, except system-critical apps and notifications with category `CALL` or `ALARM`. |
| BR-ENF-12 | Intercepts are recorded per blocked attempt, deduplicated per (target) per 60 s, as `DistractionEvent(kind = INTERCEPT)` attached to the active session (or not recorded if no session). |

---

## 9. Pairing (BR-PAIR)

| ID | Rule |
|---|---|
| BR-PAIR-01 | Codes are 8 characters from Crockford Base32, stored hashed, valid 120 s, single-use. Max 5 unconsumed codes per user; creating a 6th invalidates the oldest. |
| BR-PAIR-02 | Claim attempts are rate-limited to 10/min per IP; invalid/expired codes return `410 PAIRING_CODE_INVALID` without distinguishing the cause. |
| BR-PAIR-03 | `CAMERA_COMPANION` claims need no login; they create an `AuthSession(clientType = CAMERA_COMPANION)` for the code's user. If no session is active, the companion is bound to the user's next session started within 10 min (else revoked). Once bound it can only emit companion signals and read `{sessionId, phase, runState}` of that session. It is revoked when the bound session ends or after 12 h. |
| BR-PAIR-04 | `ANDROID_PAIRING` claims require an authenticated Android client of the **same** user; otherwise `403 PAIRING_ACCOUNT_MISMATCH`. A successful claim creates or re-activates the `Device` and emits `pairing:claimed` to the user's clients. |
| BR-PAIR-05 | `ANDROID_LOCKDOWN` claims require the same-user Android client and force an immediate enforcement-state sync and acknowledgment. |

---

## 10. AI (BR-AI)

| ID | Rule |
|---|---|
| BR-AI-01 | Daily quotas per user (local date): `SCREEN_CHECK` 600, `LARGE_TASK_ANALYSIS` 20. Exceeding returns `429 AI_QUOTA_EXCEEDED`. Quotas are configurable via env and apply to all users including admins. |
| BR-AI-02 | All model output is parsed with a Zod schema. Invalid output → one retry → `AI_INVALID_OUTPUT` failure. Failed calls do not consume quota. |
| BR-AI-03 | AI output never becomes authoritative user data without review: analysis creates `DRAFT` items and a deadline proposal; nothing is scheduled until the user confirms the deadline and accepts items (BR-PLN-02, BR-PLN-04). |
| BR-AI-04 | The AI never places blocks on the calendar. All scheduling is deterministic (BR-CAL, BR-PLN). |

---

## 11. Social (BR-SOC, Phase 4)

| ID | Rule |
|---|---|
| BR-SOC-01 | Leaderboard eligibility: `leaderboardOptIn = true`, `publicDisplayName` set, user status `ACTIVE`. Only **monitored** sessions count. |
| BR-SOC-02 | Metrics: `PRODUCTIVE_TIME` (seconds), `PRODUCTIVITY_RATE` (requires ≥ 60 monitored focus minutes in the period), `SESSIONS_COMPLETED`, `STREAK_DAYS` (current focus streak; `ALL_TIME` uses longest). Periods: `DAILY` (UTC date), `WEEKLY` (ISO week, Monday 00:00 UTC), `ALL_TIME`. Leaderboards use UTC boundaries (not user timezones) so all users share one board; a session belongs to the period containing its `endedAt`. |
| BR-SOC-03 | Leaderboards are recomputed every 10 min. Ties share a rank (1, 1, 3). Global boards return the top 100 plus the caller's own entry. |
| BR-SOC-04 | Room leaderboards rank the room's participants by metrics of sessions with that `roomId` within the period. |
| BR-SOC-05 | **Focus streak:** a local day counts when productive time ≥ 25 min. Evaluated at session end and at local-day rollover. |
| BR-SOC-06 | **Streak freeze:** one freeze is earned on every 7th consecutive counted day (max 2 held). A missed day automatically consumes one freeze; with no freeze, the streak resets to 0. |
| BR-SOC-07 | Achievements are evaluated at session end, goal achievement, and streak updates; unlocking is idempotent and triggers `ACHIEVEMENT_UNLOCKED`. |
| BR-SOC-08 | A user can be in at most one room at a time. When the host leaves, hosting transfers to the longest-present participant; an empty room closes after 5 min. |
| BR-SOC-09 | Private rooms require an 8-character invite code (Crockford Base32, hashed); the host can regenerate it, invalidating the old one. |
| BR-SOC-10 | Participants with `followsRoomTimer` automatically apply the host's room-timer commands (start/pause/resume/skip-break) to their own focus session. Each participant's monitoring data stays private; only phase/run state is shared, plus "distracted" state if `shareFocusStatusInRooms`. |
| BR-SOC-11 | Video is optional per participant; joining never requires camera or microphone. Room media is never recorded. |

---

## 12. Data Retention & Privacy (BR-DATA)

| ID | Rule |
|---|---|
| BR-DATA-01 | Camera frames are never transmitted off the device. Screen frames are transmitted only to the API for classification and forwarded only to the configured AI provider; neither the API nor clients persist or log them. |
| BR-DATA-02a | Calendar history: `MISSED`/`DONE`/`CANCELLED` task blocks and past flexible placements are kept 12 months, then deleted with the retention job. |
| BR-DATA-02 | Nightly retention job: delete `distraction_events`, `screen_checks`, `focus_session_events` older than 12 months; `notifications` older than 90 days; consumed/expired `pairing_codes` older than 1 day; `user_action_tokens` older than 7 days; revoked/expired `auth_sessions` older than 30 days; `audit_logs` older than 24 months. Session `metrics` and `daily_stats` are retained until account deletion. |
| BR-DATA-03 | Metrics persisted on `focus_sessions` remain valid after their event logs are purged; recomputation is only attempted when events exist. |
| BR-DATA-04 | Data export (JSON) includes all user-owned entities; max 1 export per local day; available for 7 days. |
| BR-DATA-05 | Account deletion lifecycle: see `user-lifecycle.md`. |

---

## 13. Tunable Constants

Define in `packages/shared/src/constants/limits.ts` (name → value). Changing a value requires updating this table.

| Constant | Value |
|---|---|
| `SESSION_HEARTBEAT_SECONDS` | 15 |
| `SESSION_HOST_LOST_SECONDS` | 120 |
| `SESSION_ABANDON_HOURS` | 6 |
| `SESSION_MAX_HOURS` | 12 |
| `SESSION_ABORT_RATIO` | 0.5 |
| `SESSION_EXTEND_OPTIONS_MINUTES` | [5, 10, 15] |
| `SESSION_MAX_EXTENSION_MINUTES` | 60 |
| `SESSION_COUNTDOWN_SECONDS` | 10 |
| `ADVANCE_TOLERANCE_SECONDS` | 3 |
| `VIOLATION_GRACE_DEFAULT/MIN/MAX` | 10 / 5 / 60 |
| `HAND_IDLE_DEFAULT/MIN/MAX` | 120 / 30 / 600 |
| `RECOVERY_STABLE_SECONDS` | 2 |
| `ALERT_REPEAT_SECONDS` / `ALERT_MAX_REPEATS` | 30 / 3 |
| ~~`SCREEN_CHECK_INTERVAL_DEFAULT/MIN/MAX`~~ | **Deprecated by CR-0003**; fixed cadence, not heartbeat settings. |
| `SCREEN_HEARTBEAT_SECONDS` / `SCREEN_CONFIRM_DELAY_SECONDS` / `SCREEN_MIN_DISPATCH_GAP_SECONDS` | 60 maximum / 5 after first qualifying result / 5 minimum between dispatches (evaluation defaults). |
| `SCREEN_IRRELEVANT_MIN_CONFIDENCE` | 0.7 |
| `SCREEN_IRRELEVANT_CONSECUTIVE` | 2 |
| `SCREEN_MAX_EDGE_PX` / `SCREEN_JPEG_QUALITY` / `SCREEN_MAX_BYTES` | 1024 / 0.6 / 409600 |
| `CALIBRATION_STALE_DAYS` | 14 |
| `PAIRING_CODE_TTL_SECONDS` / `PAIRING_CODE_LENGTH` | 120 / 8 |
| `TEMP_UNLOCK_MAX_MINUTES` | 15 |
| `EMERGENCY_UNLOCK_MINUTES` / `EMERGENCY_UNLOCK_DAILY_MAX` | 5 / 3 |
| `ENFORCEMENT_FOCUS_VALIDITY_MINUTES` / `ENFORCEMENT_REFRESH_MINUTES` | 15 / 5 |
| `ENFORCEMENT_ACK_TIMEOUT_SECONDS` | 10 |
| `INTERCEPT_DEDUPE_SECONDS` | 60 |
| `AI_QUOTA_SCREEN_CHECK` / `AI_QUOTA_LARGE_TASK_ANALYSIS` | 600 / 20 |
| `SESSION_MAX_TASKS` | 5 |
| `DEFAULT_AVAILABILITY` | every day 08:00–22:00 |
| `CALENDAR_MAX_RANGE_DAYS` | 62 |
| `TASK_BLOCK_MIN/MAX_MINUTES` / `AUTO_BLOCK_MIN_MINUTES` | 15 / 240 / 25 |
| `TASK_BLOCK_MISSED_AFTER_MINUTES` | 60 |
| `SCHEDULING_STEP_MINUTES` | 15 |
| `SCHEDULING_DEBOUNCE_SECONDS` | 60 |
| `REBALANCE_FREEZE_MINUTES` | 60 |
| `PLAN_MAX_DAILY_MINUTES_DEFAULT/MIN/MAX` | 360 / 60 / 720 |
| `PLAN_PREFERRED_BLOCK_MINUTES_DEFAULT/MIN/MAX` | 50 / 25 / 120 |
| `PLAN_MIN_GAP_MINUTES_DEFAULT` | 10 |
| `PLAN_BUFFER_RATIO` / `PLAN_BUFFER_MAX_DAYS` / `PLAN_BUFFER_MIN_SPAN_DAYS` | 0.1 / 3 / 3 |
| `DEADLINE_SUGGESTION_FACTOR` / `DEADLINE_SUGGESTION_MAX_DAYS` | 1.25 / 180 |
| `DEADLINE_EXTRACTION_MIN_CONFIDENCE` | 0.6 |
| `LARGE_TASK_ITEMS_MIN/MAX` | 3 / 40 |
| `FLEXIBLE_DEFAULT_WINDOW` | 08:00–23:00 |
| `STREAK_MIN_PRODUCTIVE_MINUTES` | 25 |
| `STREAK_FREEZE_EVERY_DAYS` / `STREAK_FREEZE_MAX` | 7 / 2 |
| `LEADERBOARD_RATE_MIN_FOCUS_MINUTES` | 60 |
| `LEADERBOARD_RECOMPUTE_MINUTES` / `LEADERBOARD_TOP_N` | 10 / 100 |
| `NOTIFICATION_THROTTLE_MAX` / `NOTIFICATION_THROTTLE_WINDOW_HOURS` | 3 / 4 |
| `ACCOUNT_DELETION_GRACE_DAYS` | 30 |
| `EVENT_RETENTION_MONTHS` | 12 |
