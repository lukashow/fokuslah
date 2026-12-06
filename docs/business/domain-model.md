# Domain Model

> **Authority:** Defines every domain entity, its logical attributes, relationships, ownership, and invariants for Phases 1–5.
>
> - Physical table names, column conventions, and indexes: [`docs/architecture/database.md`](../architecture/database.md).
> - Behavioral rules (state machines, calculations): [`feature-rules.md`](./feature-rules.md).
> - Terms: [`glossary.md`](./glossary.md).
>
> Every entity below implicitly has `id` (UUID), `createdAt`, `updatedAt` unless marked **append-only** (no `updatedAt`). All timestamps are UTC instants. `localDate` fields are `YYYY-MM-DD` in the user's timezone.
>
> **Ownership rule:** every entity marked _owned_ has a non-null `userId` and is readable/writable **only** by that user (see [`permissions.md`](./permissions.md)).

---

## 1. Entity Map

```text
User ─1:1─ UserPreferences
 │ ├─1:N─ ProductivityGoal (≤1 per period) ─── GoalAchievement (1:N)
 │ ├─1:N─ AuthSession
 │ ├─1:N─ UserActionToken
 │ ├─1:N─ FocusSession ─1:N─ FocusSessionEvent
 │ │        ├─1:N─ FocusSessionTask ──N:1── Task
 │ │        ├─1:N─ DistractionEvent
 │ │        └─1:N─ ScreenCheck
 │ ├─1:N─ CalibrationProfile
 │ ├─1:N─ DistractionTarget
 │ ├─1:N─ DailyStat / HourlyStat
 │ ├─1:N─ Task ──N:1── LargeTask (optional, P3)
 │ ├─1:N─ TaskBlock ──N:1── Task
 │ ├─1:N─ CalendarEvent
 │ ├─1:N─ AvailabilityWindow / FixedBlock
 │ ├─1:N─ FlexibleBlock ─1:N─ FlexiblePlacement
 │ ├─1:N─ Habit ─1:N─ HabitCheckIn
 │ ├─1:N─ HydrationLog
 │ ├─1:N─ Notification
 │ ├─1:N─ PushSubscription
 │ ├─1:N─ PairingCode
 │ ├─1:N─ CompanionOffer
 │ ├─1:N─ Device                                  (web + Android P1)
 │ ├─1:1─ EnforcementSettings                     (web + Android P1)
 │ ├─1:N─ WebAllowlistEntry                       (web P1)
 │ ├─1:N─ AndroidAppProfile ─┬─1:N─ AndroidAppRule (P2)
 │                           └─1:N─ AndroidAppProfileCategory (P2)
 │ ├─1:N─ EnforcementOverride                     (web + Android P1)
 │ ├─1:N─ LargeTask ─1:N─ LargeTaskDocument ─1:1─ StoredObject  (P3)
 │ ├─1:N─ AiJob, AiUsage                          (P1 usage, P3 jobs)
 │ ├─1:N─ RoomParticipant ──N:1── StudyRoom       (P4)
 │ ├─1:N─ UserAchievement ──N:1── Achievement     (P4)
 │ ├─1:1─ FocusStreak                             (P4)
 │ └─1:N─ DataExport ─1:1─ StoredObject
Global (admin-managed): Preset, MediaAsset, Achievement
System: AuditLog, LeaderboardEntry (P4)
```

---

## 2. Identity & Account (Phase 1)

CR-0034: User has nullable, owner-edited pronouns. The existing User.createdAt is the original account join instant; account age is computed, not persisted. CR-0035 adds a nullable owner-only profile status and an optional pointer to an encrypted profile avatar. The Web editor hides pronouns; existing saved data remains owned and exportable. Web auth sessions can record the broker-verified sign-in method and fresh password proof time.

### 2.1 User

| Attribute             | Type              | Rules                                                                                                   |
| ----------------------- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| email                 | string            | Unique, stored lower-cased, trimmed. Max 254.                                                           |
| firebaseUid           | string or null    | CR-0025: unique stable UID in the pinned Firebase Authentication project; null for password-only accounts before an explicit Firebase link.     |
| firebaseApprovedMethods | map or null | CR-0033: approved Firebase sign-in method to stable provider subject; null for existing accounts not yet enrolled in linkage. No tokens or passwords. |
| passwordHash          | string or null    | bcrypt cost 12 for legacy accounts; null for Firebase-only accounts; legacy accounts retain it after linking. Never returned by any API.              |
| displayName           | string            | 2–50 chars.                                                                                             |
| displayNameRequired | boolean | Compatibility marker for a nameless Firebase Web account created under CR-0030; an owner-scoped profile save clears it. A new CR-0031 signup supplies the display name before account creation. |
| role                  | `UserRole`        | `USER` (default) or `ADMIN`. `ADMIN` only via seed.                                                     |
| status                | `UserStatus`      | `PENDING_VERIFICATION` → `ACTIVE` → `PENDING_DELETION`. See [`user-lifecycle.md`](./user-lifecycle.md). |
| emailVerifiedAt       | instant?          | Set once on verification.                                                                               |
| userCategory          | `UserCategory`?   | `STUDENT`, `PROFESSIONAL`, `WORKER`, `OTHER`. Null until onboarding step 1.                             |
| focusAims             | `FocusAim`[]      | `EXAM_PREP`, `DEEP_WORK`, `HABIT_BUILDING`, `PROJECT_DELIVERY`, `BEAT_PROCRASTINATION`. Default `[]`.   |
| onboardingStep        | `OnboardingStep`? | Next step to resume; updated after every submitted step. Null once complete or after a reset.           |
| onboardingCompletedAt | instant?          | Null until onboarding finished or skipped to end.                                                       |
| termsVersion          | string            | Version string of accepted Terms & Conditions (e.g. `2026-11-01`).                                      |
| termsAcceptedAt       | instant           | Required at registration.                                                                               |
| deletionRequestedAt   | instant?          | Set when status becomes `PENDING_DELETION`.                                                             |
| lastActiveAt          | instant?          | Updated at most once per hour on authenticated request.                                                 |

Invariants: email unique (case-insensitive); exactly one `UserPreferences` row created in the same transaction as the user.

### 2.2 UserPreferences (owned, 1:1)

| Attribute                  | Type                  | Default                                                                                                                                                                        | Rules                                                                                                                               |
| -------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| locale                     | `Locale`              | `en`                                                                                                                                                                           | `en`, `ms`, `zh-CN`.                                                                                                                |
| timezone                   | string                | detected from browser at registration, else `Asia/Kuala_Lumpur`                                                                                                                | Valid IANA zone.                                                                                                                    |
| weekStartsOn               | `Weekday`             | `MONDAY`                                                                                                                                                                       | `MONDAY` or `SUNDAY`.                                                                                                               |
| theme                      | `Theme`               | `SYSTEM`                                                                                                                                                                       | `LIGHT`, `DARK`, `SYSTEM`.                                                                                                          |
| notificationSettings       | object                | see [`notifications.md`](./notifications.md)                                                                                                                                   | Per-type channel toggles, sound id, volume 0–100.                                                                                   |
| focusDefaults              | `TimerConfig` + flags | `CLASSIC` preset, `autoStartBreaks=true`, `autoStartFocus=false`                                                                                                               | Used to pre-fill new sessions.                                                                                                      |
| monitoringDefaults         | object                | components `[]`, `violationGraceSeconds=10`, `autoPauseOnViolation=true`, `handIdleThresholdSeconds=120`, `screenHeartbeatSeconds` (BR-SCR-01), alert types `[SOUND, OVERLAY]` | Used to pre-fill new sessions.                                                                                                      |
| ambience                   | object                | `musicAssetId=null`, `musicVolume=50`, `backgroundAssetId=null`, `backgroundYoutubeUrl=null`                                                                                   | YouTube URL validated (BR-TLS-06).                                                                                                  |
| monitoringConsentAt        | instant?              | null                                                                                                                                                                           | Set when the user accepts the camera monitoring disclosure.                                                                         |
| browserEnrichmentConsentAt | instant?              | null                                                                                                                                                                           | Separate opt-in with disclosure version; stale or missing consent is off. No browser context or derivative is user data to persist. |
| screenConsentAt            | instant?              | null                                                                                                                                                                           | Set when the user accepts the screen monitoring disclosure.                                                                         |
| leaderboardOptIn           | boolean               | false                                                                                                                                                                          | P4.                                                                                                                                 |
| publicDisplayName          | string?               | null                                                                                                                                                                           | P4. 3–24 chars, unique case-insensitive among opted-in users. Required if opted in.                                                 |
| shareFocusStatusInRooms    | boolean               | false                                                                                                                                                                          | P4. Whether room participants can see distraction state.                                                                            |
| planning                   | object                | `maxDailyPlannedMinutes=360`, `preferredBlockMinutes=50`, `minGapMinutes=10`                                                                                                   | Scheduler settings (BR-CAL, BR-PLN). Ranges: 60–720, 25–120 (step 5), 0–60.                                                         |

### 2.3 ProductivityGoal (owned)

| Attribute     | Type         | Rules                                                      |
| ------------- | ------------ | ---------------------------------------------------------- |
| period        | `GoalPeriod` | `DAILY`, `WEEKLY`, `MONTHLY`. Unique per (userId, period). |
| targetMinutes | int          | DAILY 15–960, WEEKLY 60–6720, MONTHLY 60–28800.            |

### 2.4 GoalAchievement (owned, append-only)

`period`, `periodStart` (localDate), `targetMinutes` (snapshot), `achievedAt`. Unique per (userId, period, periodStart).

### 2.5 AuthSession (owned)

`clientType` (`WEB`, `EXTENSION`, `ANDROID`, `CAMERA_COMPANION`), `deviceLabel`, `familyId`, `refreshTokenHash` (SHA-256), `expiresAt`, `lastUsedAt`, `revokedAt?`, `revokedReason?`, `ipHash?`, `userAgent?`, `focusSessionId?` (camera companion scope only), `deviceId?` (camera companion only: the Android `Device` whose accepted Companion Offer created it, §4.4). See [`architecture/auth.md`](../architecture/auth.md).

### 2.6 UserActionToken (owned)

`purpose` (`EMAIL_VERIFICATION`, `PASSWORD_RESET`), `tokenHash`, `expiresAt`, `consumedAt?`. Single use.

### 2.7 AuditLog (system, append-only)

`userId?` (set null on user hard delete), `actorRole`, `action` (e.g. `AUTH_LOGIN`, `AUTH_PASSWORD_CHANGED`, `ACCOUNT_DELETION_REQUESTED`, `ADMIN_PRESET_UPDATED`, `ENFORCEMENT_EMERGENCY_UNLOCK`), `entity`, `entityId?`, `details` (JSON, no PII/secrets), `ipHash?`.

### 2.8 DataExport (owned)

`status` (`QUEUED`, `READY`, `EXPIRED`, `FAILED`), `storedObjectId?`, `expiresAt` (7 days after ready).

---

### CR-0040 public sign-in method links

A mailbox link attempt belongs to one existing user and records the expected verified
email, upstream UID, method and (for Google or GitHub) verified provider subject.
The attempt stores only a confirmation hash, expires, and records whether it has been
claimed and finalized. It cannot authorize an ordinary session or itself grant a method.
It is deleted with its owner. Passwords and provider credentials are never stored in it.

## 3. Focus Sessions (Phase 1)

### 3.1 FocusSession (owned)

For SCREEN, monitoring configuration records the immutable server-accepted mode and applicable versioned consent. Absent mode on legacy sessions means extension-bound. Capture-generation state is transient; Privacy Pause is not a timer pause reason.

| Attribute            | Type                | Rules                                                                                                                                                                                                                                                                                                                                                  |
| -------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| name                 | string              | 1–100 chars.                                                                                                                                                                                                                                                                                                                                           |
| category             | `SessionCategory`   | Required.                                                                                                                                                                                                                                                                                                                                              |
| intendedActivity     | string?             | ≤ 500 chars. Pre-filled from selected tasks (BR-SES-19). Required (non-empty) if `SCREEN` enabled.                                                                                                                                                                                                                                                     |
| timerConfig          | `TimerConfig`       | Snapshot at start: `focusMinutes`, `shortBreakMinutes`, `longBreakMinutes`, `cyclesBeforeLongBreak`, `plannedCycles`, `autoStartBreaks`, `autoStartFocus`. Immutable after start.                                                                                                                                                                      |
| monitoringConfig     | object              | Snapshot: `components[]`, `handSource` (`PHONE_CAMERA` when `HAND` is enabled; `WEBCAM` is rejected, BR-MON-15), `violationGraceSeconds`, `autoPauseOnViolation`, `handIdleThresholdSeconds`, `screenHeartbeatSeconds`, `alertTypes[]`. Immutable after start.                                                                                         |
| isMonitored          | boolean             | Derived from components at start. For P2, include an explicitly enabled, privacy-cleared pickup binding even without HAND; pairing and Usage Access alone never mark a session as monitored.                                                                                                                                                           |
| calibrationProfileId | uuid?               | Required if FACE or GAZE is enabled (a `WEBCAM` profile).                                                                                                                                                                                                                                                                                              |
| currentTaskId        | uuid?               | One of the session's selected tasks (see `FocusSessionTask`); required when ≥ 1 task is selected.                                                                                                                                                                                                                                                      |
| taskBlockId          | uuid?               | The calendar task block the session was started from.                                                                                                                                                                                                                                                                                                  |
| roomId               | uuid?               | P4.                                                                                                                                                                                                                                                                                                                                                    |
| status               | `SessionStatus`     | `ACTIVE`, `COMPLETED`, `ABORTED`.                                                                                                                                                                                                                                                                                                                      |
| currentPhase         | `SessionPhase`      | Meaningful only while `ACTIVE`.                                                                                                                                                                                                                                                                                                                        |
| currentCycle         | int                 | 1-based index of current/last focus phase.                                                                                                                                                                                                                                                                                                             |
| runState             | `RunState`          | `RUNNING`, `PAUSED`, `AUTO_PAUSED`.                                                                                                                                                                                                                                                                                                                    |
| pauseReason          | `PauseReason`?      | `USER`, `PHASE_BOUNDARY`, `HOST_LOST`, `EXTENSION_DISCONNECTED`. Set only when `PAUSED`.                                                                                                                                                                                                                                                               |
| phaseStartedAt       | instant             | Start of current phase.                                                                                                                                                                                                                                                                                                                                |
| phasePlannedSeconds  | int                 | Planned length of current phase including extensions.                                                                                                                                                                                                                                                                                                  |
| phaseElapsedSeconds  | int                 | Seconds the current phase timer has counted (excludes paused time) as of `runStateChangedAt`.                                                                                                                                                                                                                                                          |
| runStateChangedAt    | instant             | Last run-state change. With `phaseElapsedSeconds` allows any client to compute remaining time.                                                                                                                                                                                                                                                         |
| hostConnectionId     | string?             | Current host socket id.                                                                                                                                                                                                                                                                                                                                |
| lastHeartbeatAt      | instant?            | Last host heartbeat.                                                                                                                                                                                                                                                                                                                                   |
| startedAt / endedAt  | instant / instant?  |                                                                                                                                                                                                                                                                                                                                                        |
| endReason            | `SessionEndReason`? | `USER_STOPPED`, `PLANNED_CYCLES_DONE`, `ABANDONED`, `ACCOUNT_DELETED`.                                                                                                                                                                                                                                                                                 |
| abortReasonText      | string?             | ≤ 280 chars, optional user-provided.                                                                                                                                                                                                                                                                                                                   |
| metrics              | `SessionMetrics`?   | Written at end (and recomputable): `totalSeconds`, `plannedFocusSeconds`, `focusSeconds`, `breakSeconds`, `pausedSeconds`, `violationSeconds`, `productiveSeconds`, `productivityPercent`, `violationCount`, `recoveryCount`, `interceptCount`, `timeToFirstViolationSeconds`, `perTask[]` (`{ taskId, focusSeconds, productiveSeconds }`, BR-PRD-11). |
| localDate            | localDate           | Local date of `startedAt` in user timezone at start. Attribution date for goals/stats.                                                                                                                                                                                                                                                                 |
| hadOverride          | boolean             | True if an emergency unlock happened during the session (web + Android P1).                                                                                                                                                                                                                                                                            |

Invariants: at most one `ACTIVE` session per user (DB partial unique index); `timerConfig` and `monitoringConfig` immutable; metrics only written by the server.

### 3.2 FocusSessionEvent (owned via session, append-only)

`sessionId`, `type` (`STARTED`, `PAUSED`, `RESUMED`, `AUTO_PAUSED`, `AUTO_RESUMED`, `PHASE_STARTED`, `PHASE_EXTENDED`, `BREAK_SKIPPED`, `HOST_CHANGED`, `TASKS_CHANGED`, `CURRENT_TASK_CHANGED`, `ENDED`), `occurredAt` (server time), `payload` (JSON, schema per type). The event log is the source of truth for metric computation, including per-task attribution.

### 3.2a FocusSessionTask (owned via session)

`sessionId`, `taskId` (set null if the task is deleted; row kept with `taskTitleSnapshot`), `taskTitleSnapshot` (≤ 200), `addedAt`, `removedAt?`, `focusSeconds`, `productiveSeconds` (written at session end from `metrics.perTask`). Unique per (sessionId, taskId). At most 5 rows with `removedAt = null` per session.

### 3.3 DistractionEvent (owned)

| Attribute | Type                   | Rules                                                                          |
| --------- | ---------------------- | ------------------------------------------------------------------------------ |
| id        | uuid                   | **Client-generated** (idempotent upsert).                                      |
| sessionId | uuid                   | Must be the user's session.                                                    |
| kind      | `DistractionKind`      | `VIOLATION` or `INTERCEPT`.                                                    |
| source    | `DistractionSource`    |                                                                                |
| startedAt | instant                | Condition onset (server-clock adjusted).                                       |
| endedAt   | instant?               | Null while ongoing. Intercepts: equal to `startedAt`.                          |
| endReason | `ViolationEndReason`?  | `RECOVERED`, `ACKNOWLEDGED`, `SESSION_PAUSED`, `PHASE_ENDED`, `SESSION_ENDED`. |
| category  | `DistractionCategory`? | For screen/site/app sources.                                                   |
| target    | string?                | Domain or package name for site/app sources. Never full URLs.                  |
| platform  | `Platform`?            | `WEB`, `ANDROID` for intercepts.                                               |

The P2 pickup is a host-recorded `VIOLATION` with `source = PHONE_PICKUP`, not an intercept. Its `target`, `category` and intercept `platform` stay absent. The ordinary event idempotency and retention rules apply after privacy clearance; no package, sensor samples, notification data or foreground/unlock history is stored. See BR-MON-18/19 for overlapping camera evidence.

### 3.4 ScreenCheck (owned, append-only)

`sessionId`, `checkedAt`, `relevance`, `category?`, `confidence` (0–1), `reasonCode` (short enum-like string), `latencyMs`, `provider`, `model`. **No image, no OCR text, no free-text model reasoning is stored.**

### 3.5 DailyStat (owned)

Unique per (userId, localDate): `focusSeconds`, `productiveSeconds`, `violationSeconds`, `sessionsCompleted`, `sessionsAborted`, `violationCount`, `monitoredProductiveSeconds`. Recomputed idempotently from sessions whenever a session with that `localDate` ends.

### 3.6 HourlyStat (owned)

Unique per (userId, localDate, hour 0–23): `focusSeconds`, `productiveSeconds`, `violationSeconds`. Focus intervals are split by **local wall-clock hour** (unlike goals, which attribute whole sessions to one date). Recomputed together with `DailyStat`. Used for best/worst hours.

---

## 4. Monitoring (Phase 1)

### 4.1 CalibrationProfile (owned)

| Attribute        | Type                    | Rules                                                                                                                                                                                                                       |
| ---------------- | ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| name             | string                  | 1–50, unique per user.                                                                                                                                                                                                      |
| cameraSource     | `HandSource`            | `WEBCAM` or `PHONE_CAMERA`; immutable (BR-MON-22).                                                                                                                                                                          |
| deviceLabel      | string?                 | Webcam label for `WEBCAM`; `android:<model>` for `PHONE_CAMERA`. Used for camera-change detection of FACE/GAZE (BR-MON-16); informational for `HAND`.                                                                       |
| algorithmVersion | int                     | Must equal current engine version to be usable without recalibration.                                                                                                                                                       |
| components       | `MonitoringComponent[]` | Which parts are calibrated: a non-empty subset of `[FACE, GAZE]` for `WEBCAM`; exactly `[HAND]` for `PHONE_CAMERA`.                                                                                                         |
| headBounds       | object?                 | `{ yawMin, yawMax, pitchMin, pitchMax }` degrees.                                                                                                                                                                           |
| gazeBounds       | object?                 | Four-point calibration: normalized iris offsets for TL, TR, BL, BR.                                                                                                                                                         |
| handSamples      | object?                 | Hand calibration (BR-MON-21): per channel (`translation`, `articulation`) `{ noise, noiseHigh, work }` in palm widths per second, plus `quality` (`GOOD`/`WEAK`) and `fps`. Required for `PHONE_CAMERA`; null for `WEBCAM`. |
| isDefault        | boolean                 | At most one default per user and `cameraSource`.                                                                                                                                                                            |
| lastValidatedAt  | instant?                | Last passed FACE/GAZE benchmark (BR-MON-17); informational.                                                                                                                                                                 |

### 4.2 DistractionTarget (owned)

`type` (`DOMAIN`, `APP_NAME`), `value` (normalized registrable domain like `youtube.com`, or app name ≤ 60 chars), `category`, `presetId?`, `blockInFocusMode` (default true, web P1), `blockUntilDailyGoal` (default false, web P1). Unique per (userId, type, value).

### 4.3 PairingCode (owned)

`purpose` (`ANDROID_LOCKDOWN` is the only purpose issued; `CAMERA_COMPANION` is kept for the browser backup plan and `ANDROID_PAIRING` is unused since CR-0013), `codeHash`, `focusSessionId?` (required for `ANDROID_LOCKDOWN`), `expiresAt` (created + 120 s), `consumedAt?`, `consumedByDeviceId?`.

### 4.4 CompanionOffer (owned)

A request to make one of the user's Android devices the camera companion (feature-rules §9).

| Attribute          | Type     | Rules                                                                                                 |
| ------------------ | -------- | ----------------------------------------------------------------------------------------------------- |
| focusSessionId     | uuid?    | Null when offered from `/focus/prepare` before the session exists; the active session for a re-offer. |
| expiresAt          | instant  | Created + `COMPANION_OFFER_TTL_SECONDS`.                                                              |
| acceptedByDeviceId | uuid?    | The Android `Device` that accepted first; set once.                                                   |
| acceptedAt         | instant? | Set with `acceptedByDeviceId`.                                                                        |
| closedReason       | enum?    | `ACCEPTED`, `CANCELLED`, `EXPIRED`, `SUPERSEDED`; null while open. At most one open offer per user.   |

---

## 5. Productivity Tools (Phase 1)

### 5.1 Task (owned)

| Attribute                                                | Type                 | Rules                                                                                                                                                                             |
| -------------------------------------------------------- | -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| title                                                    | string               | 1–200.                                                                                                                                                                            |
| notes                                                    | string?              | ≤ 5000.                                                                                                                                                                           |
| parentId                                                 | uuid?                | Owned task that is this task's parent (BR-TLS-13); null on root tasks. Deleting a parent deletes the subtree. Setting `DONE` cascades `DONE` to non-done descendants (BR-TLS-15). |
| status                                                   | `TaskStatus`         | `DRAFT` (AI only), `TODO`, `IN_PROGRESS`, `DONE`.                                                                                                                                 |
| priority                                                 | `TaskPriority`       | `LOW`, `MEDIUM` (default), `HIGH`.                                                                                                                                                |
| dueDate                                                  | localDate?           | Date-only deadline at any hierarchy level; a later subtask deadline than its nearest set ancestor is flagged, not rejected (BR-TLS-14).                                           |
| sortOrder                                                | int                  | Manual ordering within the list.                                                                                                                                                  |
| completedAt                                              | instant?             | Set when status becomes `DONE`.                                                                                                                                                   |
| source                                                   | `TaskSource`         | `USER` or `AI`.                                                                                                                                                                   |
| ~~largeTaskId~~ / ~~orderInLargeTask~~ / ~~milestoneId~~ | uuid? / int? / uuid? | ~~P3 item linkage.~~ **Deprecated by CR-0020** → a planning item is a subtask (`parentId`); execution order is child `sortOrder`; stages are intermediate stage tasks.            |
| estimatedMinutes                                         | int?                 | 5–600. Users may set it in P1; AI sets it for planning subtasks. Used by the scheduler.                                                                                           |
| createdInSessionId                                       | uuid?                | Set when quick-added from the session task panel.                                                                                                                                 |
| productiveSecondsTotal                                   | int                  | Denormalized sum of `FocusSessionTask.productiveSeconds` (updated at session end). Default 0.                                                                                     |

### 5.2 CalendarEvent (owned)

`title` (1–120), `description?` (≤ 2000), `startsAt`, `endsAt?` (≥ startsAt), `allDay` (bool), `isCountdown` (bool), `isBusy` (bool; default true for timed events, false for all-day; busy events block focus time), `color` (one of 8 palette tokens). No recurrence (recurring commitments are `FixedBlock`s).

### 5.2a CalendarImportIdentity (P3, owned)

A confirmed import records an owner-scoped, opaque key derived from the source UID and original recurrence identity (not the moved start), a normalized-content fingerprint and a reference to exactly one owned `FixedBlock` or `CalendarEvent`. The key is unique per owner and imported target identity. A duplicate submit does not create a second entity; changed content at that key is a conflict, not an overwrite. Preview creates no rows. Do not store the original file, raw UID, attendees or organizer metadata. Export/delete the owner’s imported records under the ordinary calendar lifecycle.

### 5.3 Habit (owned)

`name` (1–60), `icon` (icon registry key from `HABIT_ICON_NAMES` in `packages/shared/src/constants/icons.ts`), `frequency` (`DAILY`, `WEEKLY`, `MONTHLY`), `timesPerWeek` (1–7, WEEKLY only), `timesPerMonth` (1–31, MONTHLY only), `scheduleMode` (`TIME_OF_DAY`, `INTERVAL`; default `TIME_OF_DAY`), `reminderTimes` (1–3 local `HH:mm` values, TIME_OF_DAY only), `intervalMinutes` (15–180, INTERVAL only), `activeFrom`/`activeTo` (local `HH:mm`, same day, `activeFrom < activeTo`, default 09:00–22:00, INTERVAL only), `dailyTarget` (1–30, default 1), `remindersEnabled` (default true), `hydrationAmountMl` (50–2000, default 250; DAILY habits only, seeded water habit by default), `archivedAt?`. `INTERVAL` requires `DAILY`; `WEEKLY` and `MONTHLY` habits carry no timed reminders (FR-TLS-21).

### 5.4 HabitCheckIn (owned)

`habitId`, `localDate`, `sequence` (1…n), `loggedAt`, `clientRequestId?` (unique per habit when present; idempotent retry). Unique per (`habitId`, `localDate`, `sequence`). Cannot be in the future or older than `HABIT_CHECKIN_BACKFILL_DAYS` (BR-TLS-08). A local date counts as met when its check-ins reach the habit's target (BR-TLS-10).

### 5.5 HydrationLog (owned, append-only; deleted with its check-in)

`loggedAt`, `localDate`, `amountMl` (50–2000, default 250), `habitCheckInId` (unique; set when the log was written by a water-habit check-in; deleting the check-in removes the log). A log with a `habitCheckInId` cannot be deleted directly through `/hydration-logs/:id`.

### 5.6 MediaAsset (global, admin-managed)

`kind` (`MUSIC`, `BACKGROUND_IMAGE`, `BACKGROUND_VIDEO`), `source` (`STATIC`, `YOUTUBE`), `title`, `url` (static path under `/media/...` or YouTube video id), `license`, `attribution?`, `isActive`, `sortOrder`.

### 5.7 AvailabilityWindow (owned)

`weekday` (`Weekday`), `startTime`, `endTime` (local `HH:mm`, 15-min granularity; `endTime ≤ startTime` means the window ends the next day), `isPreferred` (bool), `effectiveFrom?`, `effectiveTo?` (localDate). Windows of the same weekday must not overlap. Max 50 per user. If a user has none, `DEFAULT_AVAILABILITY` applies (BR-CAL-02).

### 5.8 FixedBlock (owned)

`title` (1–60), `category` (`CLASS`, `SLEEP`, `WORK`, `MEAL`, `COMMUTE`, `OTHER`), `weekdays` (`Weekday[]`, ≥ 1), `startTime`, `endTime` (crossing midnight allowed), `effectiveFrom?`, `effectiveTo?`, `color`. Max 100 per user. Fixed blocks may overlap each other.

### 5.9 FlexibleBlock (owned)

`title` (1–60), `category` (`ENTERTAINMENT`, `EXERCISE`, `SOCIAL`, `REST`, `HOBBY`, `OTHER`), `durationMinutes` (15–480, step 15), `timesPerWeek` (1–14), `allowedWeekdays` (`Weekday[]`, default all), `windowStart`, `windowEnd` (local times bounding where occurrences may be auto-placed; default 08:00–23:00), `color`, `isActive`. Max 20 per user.

### 5.10 FlexiblePlacement (owned)

`flexibleBlockId`, `weekStart` (localDate aligned to `weekStartsOn`), `occurrence` (1…`timesPerWeek`), `startsAt?`, `endsAt?` (null = unplaced), `placedBy` (`USER`, `AUTO`). Unique per (flexibleBlockId, weekStart, occurrence). `USER` placements are locked.

### 5.11 TaskBlock (owned)

| Attribute           | Type              | Rules                                                                                                        |
| ------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------ |
| taskId              | uuid              | Owned, non-DRAFT task.                                                                                       |
| startsAt / endsAt   | instant           | 15–240 min, 15-min aligned (local time).                                                                     |
| status              | `TaskBlockStatus` | `PLANNED`, `DONE`, `MISSED`, `CANCELLED`.                                                                    |
| source              | `TaskBlockSource` | `USER` (P1) or `AUTO` (P3 scheduler).                                                                        |
| isLocked            | boolean           | True for `USER` blocks and any `AUTO` block the user moved/resized. The scheduler never moves locked blocks. |
| outsideAvailability | boolean           | Computed on write: block not fully inside free focus time (allowed only for `USER`, shown with a warning).   |
| focusSessionId      | uuid?             | Session started from this block.                                                                             |

Planned task blocks of the same user must not overlap each other.

---

## 6. Notifications (Phase 1)

### 6.1 Notification (owned)

`type` (`NotificationType`), `titleKey`, `bodyKey`, `params` (JSON for i18n interpolation), `readAt?`, `deliveredChannels[]`, `dedupeKey?` (unique per user when present).

### 6.2 PushSubscription (owned)

`endpoint` (unique), `p256dh`, `auth`, `userAgent`, `lastSuccessAt?`, `failureCount`. Deleted after HTTP 404/410 from push service.

---

## 7. Devices & Enforcement (browser and Android P1)

### 7.1 Device (owned)

`type` (`BROWSER_EXTENSION`, `ANDROID`), `platform` (`CHROME`, `FIREFOX`, `ANDROID`), `installationId` (client-generated UUID persisted on the device; unique per user), `name` (≤ 60), `appVersion`, `fcmToken?` (Android), `lastSeenAt`, `revokedAt?`, `authSessionId` (the auth session it uses), `capabilities[]` (`WEB_BLOCKING`, `APP_BLOCKING`, `NOTIFICATION_SUPPRESSION`).

A P2 pickup-capable installation may be separately selected for the current desktop session after privacy clearance. Treat the single owner/device/session binding as live authority, not as a permanent grant from pairing or a sensor-history entity. End or revoke the binding on session end or device revocation.

### 7.2 EnforcementSettings (owned, 1:1)

`focusModeEnabled` (false), `webStrategy` (`BLOCKLIST`), `androidFocusEnabled` (false), `dailyAccountabilityEnabled` (false), `androidDailyEnabled` (false), `suppressNotifications` (true). `dailyAccountabilityEnabled` requires a DAILY goal.

### 7.3 WebAllowlistEntry (owned)

`domain` (normalized), `presetId?`. Unique per (userId, domain).

### 7.4 AndroidAppRule (owned)

`profileId`, `packageName`, `label`, `allowDuringFocus` (bool), `allowBeforeDailyGoal` (bool), `allowNotifications` (bool), `presetId?`. Unique per (userId, profileId, packageName); the referenced profile must share the owner. Notification exceptions do not grant app access; the global `suppressNotifications` switch gates holding, not app access. Author-selected policy only, never an upload of installed or frequent apps.

### 7.4a AndroidAppProfile and AndroidAppProfileCategory (P2, owned)

- `AndroidAppProfile`: `id`, `userId`, user-editable `name`, `isDefault`. Exactly one fallback among a user's configured profiles. Its rules are copied from a preset or entered by the user; preset edits do not mutate the copy.
- `AndroidAppProfileCategory`: `userId`, `category` (`SessionCategory`), `profileId`. Unique per (userId, category); same-owner profile reference. Unmapping or deleting a non-default profile falls back rather than leaving a dangling reference. Selection, atomic replacement and limits follow BR-ENF-13/14.
- Existing flat Android rules migrate into the owner's default without loss, initially setting `allowNotifications` from `allowDuringFocus`. The two controls are independent thereafter. The legacy flat operations read/write only the default.
- Export/delete the user's authored policies under BR-DATA-04/05; no cloud or app-owned history entity for usage insights, live device signals or snoozed notifications.

### 7.5 EnforcementOverride (owned, append-only)

`kind` (`TEMPORARY_UNLOCK`, `EMERGENCY_UNLOCK`), `startedAt`, `endsAt`, `focusSessionId?`, `deviceId?`.

### 7.6 Preset (global, admin-managed)

`kind` (`DISTRACTION_SITES`, `ALLOWLIST_SITES`, `DISTRACTING_APPS`, `ANDROID_ALLOWED_APPS`, `ANDROID_SYSTEM_CRITICAL`), `key` (stable slug), `nameKey` (i18n key), `category?`, `items` (string[] of domains/app names/package names), `isActive`, `sortOrder`.

---

## 8. AI Planner (Phase 3, on the task hierarchy)

A planning project is a root `Task` (§5.1) with planning attributes; its items are subtasks and stages are intermediate stage tasks (CR-0020). There is no separate `LargeTask`/`LargeTaskMilestone` entity.

### 8.1 Planning task attributes (on the root `Task`, owned)

| Attribute           | Type              | Rules                                                                                                                                                                                                                        |
| ------------------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| title               | string            | 1–150.                                                                                                                                                                                                                       |
| description         | string?           | ≤ 10000.                                                                                                                                                                                                                     |
| type                | `LargeTaskType`   | `EXAM`, `ASSIGNMENT`, `PROJECT`, `WORK`, `OTHER`.                                                                                                                                                                            |
| importance          | int               | 1–5, default 3.                                                                                                                                                                                                              |
| topics              | string[]          | ≤ 100 items, each ≤ 200; user-entered and/or AI-proposed.                                                                                                                                                                    |
| constraints         | string?           | ≤ 2000 (e.g. "must use Java 21").                                                                                                                                                                                            |
| sessionCategory     | `SessionCategory` | Default derived from type: EXAM/ASSIGNMENT → `STUDY`, WORK → `WORK`, PROJECT/OTHER → `PERSONAL_PROJECT`; editable.                                                                                                           |
| startDate           | localDate         | Earliest date work may be scheduled. Default: creation date.                                                                                                                                                                 |
| deadline            | localDate?        | The root task's `dueDate` (date-only; end of local day for scheduling, BR-TLS-14). Null until known.                                                                                                                         |
| deadlineSource      | `DeadlineSource`? | `USER`, `EXTRACTED`, `SUGGESTED`.                                                                                                                                                                                            |
| deadlineEvidence    | object?           | `{ quote (≤ 300), documentId? }` for `EXTRACTED`.                                                                                                                                                                            |
| deadlineConfirmedAt | instant?          | Required before scheduling (BR-PLN-04).                                                                                                                                                                                      |
| status              | `PlanningStatus`  | `DRAFT` → `ANALYZING` → `REVIEW` → `SCHEDULED` → `COMPLETED`; also `ANALYSIS_FAILED`, `ARCHIVED`. The planning status lives on the root task; the task itself keeps `TaskStatus`.                                            |
| color               | string            | Palette token used for its task blocks.                                                                                                                                                                                      |
| scheduleSummary     | object?           | Last scheduling result: `{ totalMinutes, scheduledMinutes, unscheduledMinutes, workWindowEnd, warnings: [{ code, params }], computedAt }`; staged plans also identify the shortfall per stage and protected-block conflicts. |
| completedAt         | instant?          | The root task's `completedAt`: set when all accepted subtasks are `DONE` (auto) or the user marks it complete.                                                                                                               |

### 8.1a Stage tasks (owned)

A stage is an intermediate `Task` under the project root that groups its own subtasks, with title, child `sortOrder` position and an optional target `dueDate` (date-only, strictly before the confirmed final deadline). User-approved stages, not draft model proposals, provide the targets for scheduling. Undated stages have no marker. Dated markers are derived, non-busy and do not create duplicate events, countdowns or reminders. Stage deletion reassigns/ungroups subtasks (the tasks survive). See BR-PLN-15/16 for date and ordering invariants.

### 8.2 TaskDocument (owned)

`rootTaskId`, `storedObjectId`, `originalName` (≤ 255, display only), `mimeType`, `sizeBytes`, `extractedTextObjectId?`, `extractionStatus` (`PENDING`, `DONE`, `FAILED`, `UNSUPPORTED`). Existing types plus content-verified PNG/JPEG are supported. Partial/unreadable results identify affected document/pages without storing plaintext excerpts or pretending success. Originals and normalized extracted text are separate encrypted owner-bound objects. No raw OCR/raster intermediate entity.

### 8.3 StoredObject (owned)

`purpose` (`LARGE_TASK_DOCUMENT`, `EXTRACTED_TEXT`, `DATA_EXPORT`), `sizeBytes` (plaintext), `mimeType`, `sha256` (plaintext digest), `keyVersion`, `deletedAt?`. The object's `id` is the on-disk filename. See [`architecture/storage.md`](../architecture/storage.md).

### 8.4 AiJob (owned)

`type` (`LARGE_TASK_ANALYSIS`, `DOCUMENT_EXTRACTION`), `status`, `input` (JSON, references only), `resultRef?`, `errorCode?`, `startedAt?`, `finishedAt?`.

### 8.5 AiUsage (owned)

Unique per (userId, localDate, feature): `feature` (`SCREEN_CHECK`, `LARGE_TASK_ANALYSIS`), `count`, `inputTokens`, `outputTokens`.

Planning items are `Task` rows (§5.1) whose `parentId` chain ends at the project root; their calendar time is `TaskBlock` rows (§5.11) with `source = AUTO`. There is no separate plan entity.

---

## 9. Social (Phase 4)

### 9.1 StudyRoom

`hostUserId`, `name` (3–60), `visibility` (`PUBLIC`, `PRIVATE`), `inviteCodeHash?` (PRIVATE), `maxParticipants` (2–16, default 8), `status` (`OPEN`, `CLOSED`), `videoEnabled` (bool), `timerState` (JSON: phase, runState, phaseEndsAt, timerConfig; null if no shared timer), `closedAt?`.

### 9.2 RoomParticipant

`roomId`, `userId`, `role` (`HOST`, `PARTICIPANT`), `joinedAt`, `leftAt?`, `followsRoomTimer` (bool). At most one open participation (leftAt null) per user across all rooms.

### 9.3 Achievement (global)

`key` (stable slug, e.g. `SESSIONS_10`), `category` (`SESSIONS`, `FOCUS_HOURS`, `STREAK`, `QUALITY`, `GOALS`, `SOCIAL`), `nameKey`, `descriptionKey`, `icon`, `threshold` (int), `isActive`.

### 9.4 UserAchievement (owned, append-only)

`achievementKey`, `unlockedAt`, `sourceRef?`. Unique per (userId, achievementKey).

### 9.5 FocusStreak (owned, 1:1)

`currentDays`, `longestDays`, `lastCountedDate` (localDate), `freezesAvailable` (0–2), `freezesUsedDates` (localDate[]).

### 9.6 LeaderboardEntry (system, snapshot)

`scope` (`GLOBAL`, `ROOM`), `roomId?`, `metric`, `period` (`DAILY`, `WEEKLY`, `ALL_TIME`), `periodKey` (e.g. `2026-11-30`, `2026-W48`, `all`), `userId`, `rank`, `value`, `computedAt`. Replaced wholesale on each recompute.

---

## 10. Phase 5 (Native Android)

Phase 5 introduces **no new server entities**. The native app consumes the same entities through the same API. Android-local entities (Room cache tables, DataStore keys) are defined in [`architecture/android.md`](../architecture/android.md).

**Monitoring settings compatibility (CR-0003).** Deprecate `screenCheckIntervalSeconds`: retain any historical immutable session snapshot as recorded. For new sessions use the new heartbeat default, not the old interval value. An old SCREEN consent never enables enrichment; nudge preference is separately opt-in (off by default).
