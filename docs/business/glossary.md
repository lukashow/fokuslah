# Glossary

> **Authority:** This file defines the canonical vocabulary of Fokuslah!. Use these exact terms in code identifiers, UI copy keys, API fields, and documentation. If a term is missing, add it here in the same change that introduces it.
>
> **Identifier column:** the canonical identifier used in code (enum value, entity name, or domain key). Enum values are defined once in `packages/shared/src/enums/`.

## 1. Core Concepts

| Term                | Identifier         | Definition                                                                                                                                                                                         |
| ------------------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| User                | `User`             | A person with a Fokuslah! account. Every user-owned resource belongs to exactly one user.                                                                                                          |
| Admin               | `UserRole.ADMIN`   | A seeded operator account that manages global presets and catalogs. Admins cannot self-register.                                                                                                   |
| Focus Session       | `FocusSession`     | A Pomodoro-structured block of work consisting of alternating focus and break phases. The central entity of the product. Also called "session" in UI copy. Never confuse with an **Auth Session**. |
| Auth Session        | `AuthSession`      | A login on one client (web, extension, Android, camera companion) represented by a rotating refresh-token family. Stored in table `auth_sessions`.                                                 |
| Phase               | `SessionPhase`     | A segment of a focus session: `FOCUS`, `SHORT_BREAK`, or `LONG_BREAK`.                                                                                                                             |
| Cycle               | —                  | One focus phase followed by its break. `plannedCycles` = number of focus phases planned.                                                                                                           |
| Run State           | `RunState`         | Whether the current phase timer is `RUNNING`, `PAUSED` (manual or system), or `AUTO_PAUSED` (paused by an attention violation).                                                                    |
| Session Host        | —                  | The single client connection (normally a web browser tab) that owns the running timer and produces monitoring signals for a session.                                                               |
| Observer            | —                  | A non-host client of the same user displaying session state. A separately authorized signal source (e.g. the bound Android pickup device in P2) does not gain host authority.                      |
| Timer Configuration | `TimerConfig`      | Focus/break durations and cycle counts of a session (see BR-SES rules).                                                                                                                            |
| Pomodoro Preset     | `PomodoroPreset`   | Named timer configuration: `CLASSIC` (25/5/15, long break every 4) and `EXTENDED` (50/10/30, long break every 2).                                                                                  |
| Session Category    | `SessionCategory`  | `STUDY`, `WORK`, or `PERSONAL_PROJECT`.                                                                                                                                                            |
| Intended Activity   | `intendedActivity` | Free-text description of what the user intends to do in a session (e.g. "Studying Binary Search Trees"). Required when screen monitoring is enabled.                                               |

## 2. Monitoring

| Term                       | Identifier                  | Definition                                                                                                                                                                                                                                                   |
| -------------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Monitoring Component       | `MonitoringComponent`       | A selectable monitoring capability: `FACE` (presence + head position), `GAZE` (eye attention), `HAND` (hand activity, from webcam or phone camera), `SCREEN` (screen content), `MOBILE_PRESENCE` (paired Android device connected and locked down; Phase 2). |
| Monitored Session          | `isMonitored`               | A session started with FACE, GAZE, HAND or SCREEN enabled. In P2, separately opting into eligible, bound Android pickup at setup also qualifies without a camera. Pairing or mobile presence alone does not.                                                 |
| Signal                     | —                           | A derived, per-frame or per-check measurement (e.g. "face present", "gaze inside bounds"). Signals are computed on-device and never contain images.                                                                                                          |
| Condition                  | —                           | A signal state that indicates possible distraction (e.g. face absent). A condition becomes a violation only after the grace period.                                                                                                                          |
| Grace Period               | `violationGraceSeconds`     | Configurable confirmation delay for ordinary conditions; source-specific rules can replace it (e.g. Android Phone Pickup in P2). Default 10, range 5–60.                                                                                                     |
| Attention Violation        | `DistractionKind.VIOLATION` | A recorded interval during which the user was considered distracted. Has a `source`, `startedAt` (condition onset) and `endedAt`.                                                                                                                            |
| Intercept                  | `DistractionKind.INTERCEPT` | A zero-duration record that a blocked website (P1) or app (P2) was opened. Never counts toward violation time.                                                                                                                                               |
| Distraction Source         | `DistractionSource`         | Why a violation/intercept happened: `FACE_ABSENT`, `HEAD_OUT_OF_RANGE`, `GAZE_OUT_OF_RANGE`, `HAND_IDLE`, `PHONE_IN_HAND`, `SCREEN_IRRELEVANT`, `DISTRACTING_SITE`, `MOBILE_DISCONNECTED`, `BLOCKED_SITE`, `BLOCKED_APP`; P2 adds `PHONE_PICKUP`.            |
| Phone Pickup               | `PHONE_PICKUP`              | P2-only violation from eligible physical pickup of the selected, opted-in Android phone, confirmed by the desktop host. Distinct from camera-based PHONE_IN_HAND, presence loss and app intercepts.                                                          |
| Distraction Event          | `DistractionEvent`          | The persisted record of a violation or intercept.                                                                                                                                                                                                            |
| Recovery                   | `recoveredAt`               | The end of a violation caused by the condition clearing or the user acknowledging the reminder (as opposed to ending because the session paused/ended).                                                                                                      |
| Extension disconnect pause | `EXTENSION_DISCONNECTED`    | A system pause on loss of the required browser installation, not a distraction.                                                                                                                                                                              |
| Auto-Pause                 | `RunState.AUTO_PAUSED`      | Timer pause triggered by a confirmed violation when the user enabled `autoPauseOnViolation`.                                                                                                                                                                 |
| Calibration Profile        | `CalibrationProfile`        | Saved, user-named set of calibration data (head bounds, gaze bounds, hand-activity samples) for one device/environment. Contains numbers only, never images.                                                                                                 |
| Calibration Benchmark      | —                           | A short live test (≈15 s of normal work) that checks whether a calibration profile is still accurate.                                                                                                                                                        |
| Camera Companion           | —                           | A phone browser/PWA linked to a running session via a pairing code that streams **derived hand/phone signals** (not video) to the session host.                                                                                                              |
| Screen Check               | `ScreenCheck`               | One classification of a downscaled screen frame by the AI provider. Persisted without the image.                                                                                                                                                             |
| Change trigger             | —                           | A local observation that requests a fresh server check; not a relevance verdict.                                                                                                                                                                             |
| Screen heartbeat           | `screenHeartbeatSeconds`    | Maximum eligible time between fresh screen checks; distinct from the session/socket heartbeat.                                                                                                                                                               |
| Fresh confirmation         | —                           | A second distinct server verdict on a newly sampled frame; a retry or cache hit is not evidence.                                                                                                                                                             |
| Browser enrichment         | —                           | Separately consented, redacted context used only for the current screen-check prompt.                                                                                                                                                                        |
| Screen Relevance           | `ScreenRelevance`           | `RELEVANT`, `IRRELEVANT`, or `UNCERTAIN`.                                                                                                                                                                                                                    |
| Distraction Category       | `DistractionCategory`       | `SOCIAL_MEDIA`, `VIDEO_STREAMING`, `GAMING`, `MESSAGING`, `NEWS`, `SHOPPING`, `ENTERTAINMENT`, `ADULT`, `OTHER`.                                                                                                                                             |
| Distraction Target         | `DistractionTarget`         | A user-configured distracting domain or desktop application name, optionally created from a preset.                                                                                                                                                          |

## 3. Productivity Metrics

All metrics are defined precisely in [`feature-rules.md` §2](./feature-rules.md#2-productivity-calculation-br-prd). Do not redefine them elsewhere.

| Term                      | Identifier                    | Definition (summary)                                                                                 |
| ------------------------- | ----------------------------- | ---------------------------------------------------------------------------------------------------- |
| Focus Time                | `focusSeconds`                | Time spent in focus phases while `RUNNING` or `AUTO_PAUSED`. Excludes manual pauses and breaks.      |
| Violation Time            | `violationSeconds`            | Union of all violation intervals, clipped to focus time.                                             |
| Productive Time           | `productiveSeconds`           | Focus Time − Violation Time. Also called "actual productive time" / "real productivity time".        |
| Productivity Percentage   | `productivityPercent`         | Productive ÷ Focus × 100, one decimal. `null` when Focus Time is 0.                                  |
| Planned Focus Time        | `plannedFocusSeconds`         | Sum of planned focus-phase durations including extensions ("total scheduled focus time").            |
| Time to First Distraction | `timeToFirstViolationSeconds` | Focus Time elapsed before the first violation started. `null` if none.                               |
| Productivity Goal         | `ProductivityGoal`            | A target of productive minutes per `GoalPeriod`: `DAILY`, `WEEKLY`, `MONTHLY`.                       |
| Goal Achievement          | `GoalAchievement`             | Record that a goal period's target was reached. Used for notifications and history.                  |
| Local Date                | `localDate`                   | Calendar date in the user's configured IANA timezone. All day/week/month boundaries use local dates. |
| Focus Streak              | `FocusStreak`                 | Consecutive local days with ≥ 25 productive minutes (Phase 4).                                       |
| Streak Freeze             | —                             | Earned token that preserves a focus streak for one missed day (Phase 4).                             |

## 4. Productivity Tools

| Term               | Identifier         | Definition                                                                                                                                                                                     |
| ------------------ | ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Task               | `Task`             | A to-do item. Created by the user (also from the session task panel) or generated by AI as a subtask of a Large Task (Phase 3). Single unified entity. UI may call AI-generated tasks "items". |
| Draft Task         | `TaskStatus.DRAFT` | AI-generated task awaiting user review. Not visible in the normal to-do list.                                                                                                                  |
| Session Tasks      | `FocusSessionTask` | The 0–5 tasks selected for a focus session. One of them is the **Current Task** (`currentTaskId`), which receives time attribution.                                                            |
| Session Task Panel | —                  | In-session side panel showing selected tasks, next items of the same large task, the to-do list, and quick-add.                                                                                |
| Calendar Event     | `CalendarEvent`    | A user-created one-off dated event; can be a countdown and can be **busy** (`isBusy`, blocks focus time).                                                                                      |
| Countdown          | `isCountdown`      | A calendar event displayed with remaining time on the dashboard.                                                                                                                               |

## 4a. Calendar & Time Planning (Phase 1)

| Term                  | Identifier               | Definition                                                                                                                                                             |
| --------------------- | ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Availability Window   | `AvailabilityWindow`     | Recurring weekly time window when the user can focus (optionally preferred).                                                                                           |
| Fixed Block           | `FixedBlock`             | Recurring weekly unavailable time (lecture, sleep, work, meal, commute, other), optionally within a date range.                                                        |
| Timetable Import (P3) | `CalendarImportIdentity` | A one-time, user-confirmed file import into fixed blocks/events. The identity prevents duplicate writes; it is not an external subscription or a stored calendar file. |
| Flexible Block        | `FlexibleBlock`          | Template for personal time with a fixed duration and weekly frequency but no fixed slot (e.g. entertainment 2 h × 3/week).                                             |
| Flexible Placement    | `FlexiblePlacement`      | One occurrence of a flexible block placed in a specific week, placed by the user (`USER`, locked) or automatically (`AUTO`, movable).                                  |
| Task Block            | `TaskBlock`              | Calendar time reserved to work on one task. Created by the user (P1) or by the scheduler (P3).                                                                         |
| Locked Block          | `isLocked`               | A task block or placement the scheduler must not move (user-created or user-edited).                                                                                   |
| Busy Time             | —                        | Union of fixed block occurrences, busy events, flexible placements, and planned task blocks.                                                                           |
| Free Focus Time       | —                        | Availability window occurrences minus busy time minus the past. The only time the scheduler may use.                                                                   |
| Scheduler             | —                        | Deterministic algorithm that places flexible blocks (P1) and task blocks (P3) into free time. Not AI.                                                                  |
| Habit                 | `Habit`                  | A recurring behavior the user tracks with check-ins.                                                                                                                   |
| Check-in              | `HabitCheckIn`           | Mark that a habit was done on a local date.                                                                                                                            |
| Habit Streak          | —                        | Consecutive scheduled periods in which a habit's target was met.                                                                                                       |
| Hydration Reminder    | —                        | Client-side periodic reminder to drink water.                                                                                                                          |
| Ambience              | —                        | Background music and visual background shown during sessions.                                                                                                          |
| Media Asset           | `MediaAsset`             | Catalog entry for built-in music, background image, background video, or a YouTube background.                                                                         |

## 5. Devices & Enforcement (browser P1, Android P2)

| Term                      | Identifier                             | Definition                                                                                                                                                                           |
| ------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Device                    | `Device`                               | A registered long-lived client: `BROWSER_EXTENSION` or `ANDROID`.                                                                                                                    |
| Pairing Code              | `PairingCode`                          | Short-lived (120 s), single-use code shown as a QR to link a phone/device. Purposes: `CAMERA_COMPANION`, `ANDROID_PAIRING`, `ANDROID_LOCKDOWN`.                                      |
| Enforcement               | —                                      | Restricting access to websites (extension) and apps/notifications (Android).                                                                                                         |
| Focus Mode                | `EnforcementMode.FOCUS`                | Enforcement active while the user has an active focus session.                                                                                                                       |
| Daily Accountability Mode | `EnforcementMode.DAILY_ACCOUNTABILITY` | Enforcement active all day until the user's daily productivity goal is reached.                                                                                                      |
| Blocklist Strategy        | `WebStrategy.BLOCKLIST`                | Block only the listed distracting domains.                                                                                                                                           |
| Allowlist Strategy        | `WebStrategy.ALLOWLIST`                | Block every domain except the web allowlist (a.k.a. whitelist).                                                                                                                      |
| Lockdown                  | —                                      | Android enforcement state where only allowed apps can be opened.                                                                                                                     |
| Android App Profile       | `AndroidAppProfile`                    | Owner-edited app access and notification policy; a session category can select it, with a default fallback. Not an inventory of installed or frequently used apps.                   |
| Notification Exception    | `AndroidAppRule.allowNotifications`    | Per-profile, per-app “Allow notifications & sound”: leave this app's notifications to Android during focus lock. Independent of app access; does not override system sound settings. |
| Enforcement State         | `EnforcementState`                     | Server-computed snapshot telling enforcing clients what to block right now. Versioned.                                                                                               |
| Temporary Unlock          | —                                      | User-requested pause of enforcement during a manual pause or break (≤ 15 min). Re-locks automatically.                                                                               |
| Emergency Unlock          | `EnforcementOverride`                  | Friction-gated 5-minute unlock available any time; recorded as an override.                                                                                                          |
| System-Critical App       | —                                      | Android app that must never be blocked (dialer, SMS, launcher, settings, Fokuslah!, emergency, input methods).                                                                       |
| Preset                    | `Preset`                               | Admin-managed reusable list: distraction sites, allowlist sites, Android allowed apps, Android system-critical apps.                                                                 |

## 6. AI Planner (Phase 3)

| Term                                | Identifier                      | Definition                                                                                                                                                                                                       |
| ----------------------------------- | ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Large Task                          | `LargeTask`                     | A large piece of work the user submits for planning (e.g. "OOP Assignment 1"). Types: `EXAM`, `ASSIGNMENT`, `PROJECT`, `WORK`, `OTHER`. Its items are normal `Task`s with `largeTaskId`.                         |
| Large Task Document                 | `LargeTaskDocument`             | A user-uploaded brief (PDF, DOCX, Markdown, TXT or printed PNG/JPEG). Originals and normalized extracted text are stored separately, encrypted.                                                                  |
| Milestone (stage)                   | `LargeTaskMilestone`            | An ordered group of tasks within one large task. A confirmed optional target date is displayed as a non-busy marker, not another task, calendar event or final deadline.                                         |
| Effective Deadline                  | —                               | Date used to prioritize a project’s next eligible stage in rebalance: the earliest applicable confirmed stage target or the parent final deadline. A separate buffered work-window end bounds actual allocation. |
| Optical Character Recognition (OCR) | —                               | Server-side extraction of printed text from an uploaded photo or a PDF page without usable native text; distinct from AI analysis or live monitoring.                                                            |
| Analysis                            | `AiJobType.LARGE_TASK_ANALYSIS` | AI job that detects the deadline and proposes the breakdown into draft items.                                                                                                                                    |
| Deadline Source                     | `DeadlineSource`                | `USER` (entered), `EXTRACTED` (found by AI with evidence quote), `SUGGESTED` (computed from capacity).                                                                                                           |
| Deadline Evidence                   | `deadlineEvidence`              | Short quote (≤ 300 chars) from the description/document that states the deadline.                                                                                                                                |
| Breakdown                           | —                               | The ordered list of items (subtasks) with estimates for a large task; may include stage suggestions for the user to review.                                                                                      |
| Work Window                         | —                               | From the large task's start date to its deadline minus the buffer; the period the scheduler spreads items across.                                                                                                |
| Rebalance                           | —                               | Recomputing all unlocked future auto task blocks after misses or changes.                                                                                                                                        |
| AI Job                              | `AiJob`                         | Asynchronous AI operation with status `QUEUED`, `RUNNING`, `SUCCEEDED`, `FAILED`.                                                                                                                                |
| AI Quota                            | —                               | Per-user daily limit for AI operations (screen checks, large task analyses).                                                                                                                                     |

## 7. Social (Phase 4)

| Term                | Identifier          | Definition                                                                     |
| ------------------- | ------------------- | ------------------------------------------------------------------------------ |
| Study Room          | `StudyRoom`         | Virtual room where users study together with optional video.                   |
| Room Host           | `RoomRole.HOST`     | Creator/controller of a study room.                                            |
| Room Timer          | —                   | Shared Pomodoro timer controlled by the host that participants may follow.     |
| Leaderboard         | —                   | Ranking of opted-in users by a `LeaderboardMetric` over a `LeaderboardPeriod`. |
| Public Display Name | `publicDisplayName` | Name shown on leaderboards and in rooms. Distinct from account display name.   |
| Achievement         | `Achievement`       | Catalog badge unlocked by milestones.                                          |
| Personal Record     | —                   | Best-ever value of a metric (e.g. longest violation-free focus).               |

## 8. Forbidden / Deprecated Terms

Do not use these terms in new code or docs:

| Do not use                                                          | Use instead                                                          | Reason                                                                           |
| ------------------------------------------------------------------- | -------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Team, Workspace, Membership                                         | — (not in product)                                                   | Product has no team tenancy. Social features use **Study Room**.                 |
| Project (as an entity)                                              | `Task`, `LargeTask`, or `SessionCategory.PERSONAL_PROJECT`           | No project entity exists.                                                        |
| Assessment, Plan, Plan Block, Availability Slot, Unavailable Period | `LargeTask`, `TaskBlock`, `AvailabilityWindow`, busy `CalendarEvent` | Replaced by the calendar + large-task model.                                     |
| Flow State                                                          | Focus Time / Productive Time                                         | Undefined metric.                                                                |
| Blacklist / Whitelist (in code)                                     | Blocklist / Allowlist                                                | Inclusive naming. UI copy may say "whitelist" only if a translation requires it. |
| `sessions` (table for tokens)                                       | `auth_sessions`                                                      | Avoids confusion with focus sessions.                                            |
