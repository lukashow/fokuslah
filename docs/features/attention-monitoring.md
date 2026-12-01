# Feature: Attention & Physical Activity Monitoring

| Phase                                    | Domain keys            | Depends on                                                | Rules                                                                                                                                        |
| ---------------------------------------- | ---------------------- | --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| P1 camera; P2 gated Android pickup input | `attention-monitoring` | focus-sessions, users (consents), devices (pairing codes) | BR-MON-*, BR-DATA-01, [architecture/monitoring.md](../architecture/monitoring.md), [ADR 0010](../adr/0010-on-device-attention-monitoring.md) |

## 1. Purpose

Estimate whether the user is engaged in their intended work using on-device computer vision (face presence, head position, eye gaze, hand activity, phone in hand), record attention violations, and help the user recover focus — **without any camera image leaving the device**.

## 2. Scope

**In:** consent disclosure, calibration (head, gaze 4-point, hand), calibration profiles (CRUD, default, staleness, benchmark), runtime detection on the web host, phone camera companion page (hand/phone signals), violation state machine, alerts and focus overlay, auto-pause integration, monitoring status UI.
**Out:** screen content (screen-monitoring), mobile presence (enforcement/device-pairing, P2), Android-native camera inference (P5, android-app.md).
P2 only: the desktop host may accept an explicitly enabled pickup source from one bound Android phone without camera input (FR-ATT-12). Pairing alone does not enable sensing. No live processing or relay until PRV-05 review and a separate architecture decision clear this source.

## 3. User Flows

1. **Consent:** first time any camera component is selected → disclosure dialog (what is processed, that frames never leave the device, how to turn off) → Accept → `POST /users/me/consents {CAMERA_MONITORING}`.
2. **Calibration wizard** (`/focus/calibrate?profile=…`):
   - Camera selection + preview + lighting/framing check (face must be detected and centered).
   - **Head (FACE):** look forward, then turn to leftmost, rightmost, topmost, bottommost working positions (2 s hold each) → `headBounds`.
   - **Gaze (GAZE):** keep head still; look at 4 on-screen dots TL, TR, BL, BR (2 s each, 2 rounds) → `gazeBounds`.
   - **Hand (HAND):** demonstrate hands stationary (5 s), holding phone (5 s), typing or writing (10 s) → `handSamples`.
   - Results per component with retry → save to new or existing profile (name, set default).
3. **Pre-session check** (in `/focus/prepare`): select profile; if stale (BR-MON-16) run benchmark (BR-MON-17) with live overlay; on fail recalibrate only failing component.
4. **Phone camera companion:** host shows QR (pairing code `CAMERA_COMPANION`) → phone opens `/companion/camera?code=…` → claims code → grants camera permission → optional on-phone hand calibration (stationary/phone/working) → streams signals; host shows "Phone camera connected".
5. **During session:** status chips (Face ✓, Gaze ✓, Hands ✓, Phone camera ✓); on violation: chime + full-screen overlay "Let's get back to focus" with source text, live violation duration and "I'm back" button; overlay disappears on recovery.
6. **Camera lost** (permission revoked/device unplugged): status chip turns red; no violations from camera sources while lost; banner offers reconnect. Camera loss is **not** a violation.

## 4. Functional Requirements

| ID        | Requirement                                                                                                                                                                                                                                                                                                                                                    |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FR-ATT-01 | P1 camera inference runs in the browser via MediaPipe Tasks Vision (Face Landmarker with blendshapes/iris, Hand Landmarker, Object Detector for `cell phone`). Model files are self-hosted under `apps/web/public/models/` (no third-party CDN at runtime).                                                                                                    |
| FR-ATT-02 | No video frame, image, landmark stream, or embedding is sent to the server. Only `DistractionEvent`s and calibration numbers are persisted.                                                                                                                                                                                                                    |
| FR-ATT-03 | Processing rate: target 10 fps when the tab is visible; the engine MUST continue at ≥ 1 fps when the tab is hidden (see architecture/monitoring.md for the required technique). If effective rate drops below 1 fps for > 10 s, show "Monitoring paused – keep Fokuslah! visible or use mini window" and do not raise camera-based violations during that gap. |
| FR-ATT-04 | Condition detection and the violation state machine follow BR-MON-02…13 and are implemented as pure TypeScript (`apps/web/features/attention-monitoring/engine/`) independent of MediaPipe, fed by a `SignalFrame` stream.                                                                                                                                     |
| FR-ATT-05 | Violations are posted via the session distraction endpoint immediately on confirmation (open) and on end (closed); failures are queued in memory and retried with backoff; the queue is flushed on session end.                                                                                                                                                |
| FR-ATT-06 | Auto-pause/resume commands are sent per BR-MON-05/06 only if `autoPauseOnViolation`.                                                                                                                                                                                                                                                                           |
| FR-ATT-07 | Calibration profiles: max 10 per user; exactly zero or one `isDefault`; deleting the default leaves none default. `algorithmVersion` = `MONITORING_ENGINE_VERSION` constant (shared).                                                                                                                                                                          |
| FR-ATT-08 | A "Mini window" button opens a Document Picture-in-Picture window (Chromium) showing timer + status so monitoring continues while the user works in other windows; Firefox shows guidance to keep the window visible.                                                                                                                                          |
| FR-ATT-09 | Phone companion signals (`companion:signal`) carry `{ sessionId, at, handState: IDLE                                                                                                                                                                                                                                                                           | WORKING | PHONE | NO_HANDS, phoneDetected: boolean, fps }`at most 2 messages/second; the host treats them as the HAND source when`handSource = PHONE_CAMERA`. Companion disconnect for > 15 s shows a warning and suspends HAND conditions. |
| FR-ATT-10 | All thresholds come from `packages/shared/src/constants/limits.ts` and the session's `monitoringConfig`; nothing is hard-coded in the engine.                                                                                                                                                                                                                  |
| FR-ATT-11 | A developer debug panel (`?debug=monitoring`, only when `NEXT_PUBLIC_ENABLE_DEBUG=true`) shows live signals, fps and condition timers. Never shows in production builds.                                                                                                                                                                                       |
| FR-ATT-12 | P2: only the desktop host ViolationEngine confirms a fresh bound-device pickup under BR-MON-18/19; it opens/closes one ordinary `VIOLATION/PHONE_PICKUP` using the existing host-only path. Do not run a second grace timer on Android or treat loss as pickup.                                                                                                |

## 5. Data

`CalibrationProfile`, `DistractionEvent`, `PairingCode`, `AuthSession (CAMERA_COMPANION)`, `UserPreferences.monitoringConsentAt` — [domain-model.md](../business/domain-model.md) §3.3, §4.1, §4.3.

## 6. API

| Method & path                           | Auth        | Request                                                                               | Response                 | Errors                                                        |
| --------------------------------------- | ----------- | ------------------------------------------------------------------------------------- | ------------------------ | ------------------------------------------------------------- |
| `GET /calibration-profiles`             | User        | —                                                                                     | `CalibrationProfile[]`   | —                                                             |
| `POST /calibration-profiles`            | User        | `CreateCalibrationProfileSchema`                                                      | `201 CalibrationProfile` | `CALIBRATION_PROFILE_LIMIT`, `CALIBRATION_PROFILE_NAME_TAKEN` |
| `PATCH /calibration-profiles/:id`       | User        | `UpdateCalibrationProfileSchema` (name, isDefault, component data, `lastValidatedAt`) | `CalibrationProfile`     | `CALIBRATION_PROFILE_NOT_FOUND`                               |
| `DELETE /calibration-profiles/:id`      | User        | —                                                                                     | `204`                    | `CALIBRATION_PROFILE_NOT_FOUND`                               |
| `POST /focus-sessions/:id/distractions` | User (host) | see focus-sessions                                                                    | —                        | —                                                             |
| Pairing endpoints                       | —           | see [device-pairing.md](./device-pairing.md)                                          | —                        | —                                                             |

## 7. Realtime Events

| Event              | Direction                                  | Payload                             |
| ------------------ | ------------------------------------------ | ----------------------------------- |
| `companion:signal` | Companion → S → host (`session:{id}` room) | `CompanionSignalSchema`             |
| `companion:status` | S → host                                   | `{ sessionId, connected: boolean }` |

P2 pickup is a separate candidate channel (`android:pickup`, not the P1 camera `companion:signal`). An approved transport and PRV-05 review are prerequisites; only the current desktop host receives derived transitions, never the session room. See [device pairing](./device-pairing.md) and [realtime architecture](../architecture/realtime.md).

## 8. UI

Routes: `/focus/calibrate`, `/settings/calibration` (profile list: rename, set default, recalibrate, delete), `/companion/camera` (mobile-first, no app chrome, works without login after code claim; keeps screen awake via Wake Lock API).

Required states: no camera available, permission denied (with browser-specific instructions), camera in use by another app, low light / face not found during calibration, model loading (show progress; models cached by the service worker), unsupported browser (no WebGL/WASM SIMD).

Alert overlay: accessible (focus trapped, `role="alertdialog"`), respects reduced motion, sound per notification preferences.

## 9. Platform Notes

- Desktop Chrome/Edge/Firefox latest 2 versions supported for host; mobile Chrome (Android) and Safari (iOS ≥ 17) supported for the companion page.
- The paired Android companion may supply gated P2 pickup evidence; native camera monitoring remains P5. Neither changes the P1 phone-camera page.

## 10. Acceptance Criteria

| ID        | Criterion                                                                                                                                                                                                                                                                                                                                                            |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-ATT-01 | With a synthetic signal stream (engine unit test), a face absence of 8 s with grace 10 s produces no violation; 12 s produces one violation with `startedAt` at onset.                                                                                                                                                                                               |
| AC-ATT-02 | Face absence suppresses head/gaze violations for the same interval (BR-MON-03).                                                                                                                                                                                                                                                                                      |
| AC-ATT-03 | HAND_IDLE is not raised while gaze is in range (BR-MON-11).                                                                                                                                                                                                                                                                                                          |
| AC-ATT-04 | Network inspection during a monitored session shows no request or socket payload containing image data from the camera.                                                                                                                                                                                                                                              |
| AC-ATT-05 | Starting a session with a profile whose `algorithmVersion` is outdated returns 422 `CALIBRATION_REQUIRED`.                                                                                                                                                                                                                                                           |
| AC-ATT-06 | With auto-pause on, a confirmed violation pauses the timer; recovering resumes it; focus/violation metrics match BR-PRD.                                                                                                                                                                                                                                             |
| AC-ATT-07 | Phone companion: claiming a code twice fails the second time; after session end the companion token is rejected.                                                                                                                                                                                                                                                     |
| AC-ATT-08 | Revoking camera permission mid-session shows the lost state and produces no camera violations.                                                                                                                                                                                                                                                                       |
| AC-ATT-09 | Pressing "I'm back" ends the violation with `ACKNOWLEDGED` and resumes the timer if no other violation is open.                                                                                                                                                                                                                                                      |
| AC-ATT-10 | In a simulated desktop focus session 9 s yields nothing; 10 s continuously eligible yields one violation backdated to onset. Break/manual or technical pause discards candidates; auto-pause monitors recovery only. Verify two-second clear/acknowledgment, auto-resume only after all violations close, and productive-time subtraction.                           |
| AC-ATT-11 | In both arrival orders, overlapping PHONE_IN_HAND/confirmed PHONE_PICKUP produce one logical ID and at most one confirmation alert/auto-pause when enabled; prefer pickup in the overlap, preserve camera-only time and subtract the union once. Reordered/duplicate/stale inputs cannot add, replay or prolong a penalty; distinct episodes still count separately. |

## 11. Test Requirements

- Unit (Vitest, web): violation state machine with scripted `SignalFrame` sequences for every BR-MON rule; gaze/head bound math; hand nearest-centroid classifier.
- Playwright: Chromium with `--use-fake-ui-for-media-stream --use-fake-device-for-media-stream`; the engine accepts an injected `SignalSource` in test builds (`NEXT_PUBLIC_MONITORING_TEST_SOURCE=1`) to script signals deterministically. Real MediaPipe inference is covered by a manual QA checklist in `apps/web/tests/manual/monitoring-checklist.md`.
