# Feature: Android Application (Companion → Full Native App)

| Phase                 | Location       | Depends on                   | Rules                                                                                                                           |
| --------------------- | -------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| P2 companion, P5 full | `apps/android` | All API features; Kotlin SDK | BR-ENF-_, BR-PAIR-_, BR-PRD-10, [architecture/android.md](../architecture/android.md), [ADR 0013](../adr/0013-android-stack.md) |

## 1. Purpose

- **Phase 2 — Companion:** enforce focus on the phone (app blocking, notification suppression) and report presence, paired to the user's account.
- **Phase 5 — Full app:** standalone native app with the platform's core features, except screen content monitoring (scope limitation).

## 2. Phase 2 Companion Scope

| Area        | Included                                                                                                                                   |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Auth        | Login, logout, token refresh (registration opens the web app in a Custom Tab)                                                              |
| Pairing     | QR scan (`ANDROID_PAIRING`, `ANDROID_LOCKDOWN`), deep links, device registration, FCM token registration                                   |
| Permissions | Prominent disclosure, Accessibility service, Notification listener, POST_NOTIFICATIONS, battery optimization exemption request (explained) |
| Allowlists  | Two-condition app allowlist (during focus / before daily goal), presets, system-critical locked list                                       |
| Enforcement | Apply `EnforcementState`, BlockActivity, notification suppression, temporary/emergency unlock UI, intercept batching, ack                  |
| Status      | Home screen: lock status, active session phase/remaining (observer), today's progress vs daily goal                                        |
| Presence    | Socket connection while app process alive; FCM data wakeups                                                                                |

Not in P2: starting/controlling sessions from the phone (except pause/resume/stop buttons on the status screen, which call the API), analytics, tools, AI, social.

## 3. Phase 5 Full App Parity Matrix

| Feature spec         | P5 Android support                                                                                                                                                                                                           |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| auth                 | Full: register, verify (opens link; app polls), login, reset password, sessions list                                                                                                                                         |
| users                | Profile, preferences (theme/locale/timezone), goals, notifications settings, onboarding (native steps), consents, delete account, export request                                                                             |
| focus-sessions       | Full host: setup with task selection, session task panel, presets, countdown, timer in a foreground service (`FOREGROUND_SERVICE_SPECIAL_USE` or `dataSync` as allowed), heartbeat, all commands, summary, history           |
| attention-monitoring | Optional front-camera monitoring with MediaPipe Tasks Vision for Android (face, head, gaze, hand), on-device only, same rules BR-MON-*, own calibration profiles (`deviceLabel = "android:<model>"`)                         |
| screen-monitoring    | **Not supported** (scope). UI hides SCREEN component.                                                                                                                                                                        |
| analytics            | Dashboard, overview, trends (week/month), hours, distractions, insights; charts with Vico (Compose)                                                                                                                          |
| productivity-tools   | Tasks, habits, hydration reminders (WorkManager/AlarmManager), ambience: built-in music via Media3 ExoPlayer; backgrounds images only (no YouTube backgrounds on Android)                                                    |
| calendar             | Day and week views, task blocks (create by picking a task and time, move via long-press drag), start session from block, flexible placement, simplified setup editors for availability/fixed/flexible blocks, month overview |
| notifications        | FCM + in-app center                                                                                                                                                                                                          |
| device-pairing       | Same as P2 + can act as host while another device observes                                                                                                                                                                   |
| enforcement          | Same as P2 + settings UI natively                                                                                                                                                                                            |
| planner              | Large tasks list/detail, deadline confirmation, item review/accept, progress; document upload **out** in P5 (view-only document list)                                                                                        |
| social               | Rooms with LiveKit Android SDK, leaderboards, achievements, streak                                                                                                                                                           |

## 4. Functional Requirements

| ID        | Requirement                                                                                                                                                                                   |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FR-AND-01 | All HTTP calls go through the generated Kotlin SDK (`packages/sdk/kotlin`), wrapped by repositories in `data/`. No hand-written Retrofit interfaces for endpoints in the OpenAPI spec.        |
| FR-AND-02 | Realtime via Socket.IO Java client; event payload classes come from the Kotlin SDK models generated from realtime schemas included in the OpenAPI document (see architecture/realtime.md §6). |
| FR-AND-03 | Tokens stored in DataStore encrypted with a Keystore-backed AES key (Tink `Aead`); refresh rotation identical to other clients.                                                               |
| FR-AND-04 | Enforcement state persisted in DataStore and applied by the services even when the UI is not running; `validUntil` honored (BR-ENF-09).                                                       |
| FR-AND-05 | `computeSessionMetrics` and `computeEnforcementState` Kotlin ports (`domain/`) pass the shared JSON test vectors (BR-PRD-10). P2 needs only the enforcement allowed-set logic.                |
| FR-AND-06 | Offline: P5 caches lists (Room) for read; session commands require connectivity; distraction events are queued in Room and flushed (idempotent ids).                                          |
| FR-AND-07 | Localization: `values/`, `values-ms/`, `values-zh-rCN/` with the same keys semantics as web messages; locale follows the user preference after login.                                         |
| FR-AND-08 | Min SDK 26, target SDK = latest stable required by Google Play at release time.                                                                                                               |

## 5. UI Screens (Compose)

P2: `LoginScreen`, `PairScanScreen`, `PairConfirmScreen`, `PermissionsScreen`, `AllowlistScreen`, `HomeStatusScreen`, `BlockActivity`, `UnlockSheet`, `SettingsScreen` (logout, unpair, about). P5 adds screens per parity matrix under `ui/<domain>/`.

## 6. Acceptance Criteria

| ID        | Criterion                                                                                                                                                             |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-AND-01 | (P2) After pairing and permissions, starting a session on web blocks a non-allowed app on the emulator within 5 s (instrumented test with a fake FCM/socket trigger). |
| AC-AND-02 | (P2) Notification from a blocked app during focus lock is cancelled; from the dialer it is not.                                                                       |
| AC-AND-03 | (P2) Killing the app process keeps enforcement active via the accessibility service until `validUntil`.                                                               |
| AC-AND-04 | (P2) Expired state unlocks everything.                                                                                                                                |
| AC-AND-05 | (P5) Kotlin metrics port passes all vectors V1–V8.                                                                                                                    |
| AC-AND-06 | (P5) A session hosted on Android keeps heartbeats with the screen off for 30 min (foreground service).                                                                |
| AC-AND-07 | No hand-written DTO duplicates a generated SDK model (lint/check script).                                                                                             |

## 7. Test Requirements

JVM unit tests (`app/src/test`) for domain logic, repositories (MockWebServer), ViewModels (Turbine + coroutines test). Instrumented tests (`app/src/androidTest`, AndroidTest) for services, BlockActivity, Compose UI flows (pairing, allowlist). See [standards/testing.md](../standards/testing.md) §7.
