# On-Device Monitoring Engine (Web)

> **Authority:** How attention monitoring runs in the browser. Rules: BR-MON-_, BR-SCR-_ in [feature-rules.md](../business/feature-rules.md). Decision: [ADR 0010](../adr/0010-on-device-attention-monitoring.md). Feature: [features/attention-monitoring.md](../features/attention-monitoring.md).

## 1. Layered Design

```text
 ┌──────────────── apps/web/features/attention-monitoring ─────────────────┐
 │  UI (React): calibration wizard, status chips, overlay, debug panel     │
 │        ▲ store updates                         │ user actions           │
 │  ┌─────┴───────────────────────────────────────▼─────────────────────┐  │
 │  │ MonitoringController (main thread, TS)                            │  │
 │  │  - owns MediaStreams, frame pump, worker, companion & screen feeds│  │
 │  │  - forwards SignalFrames to ViolationEngine                       │  │
 │  │  - executes engine outputs (POST distractions, auto-pause, alerts)│  │
 │  └─────┬──────────────────────────────▲────────────────────────────────┘ │
 │        │ VideoFrame / ImageBitmap     │ SignalFrame                     │
 │  ┌─────▼──────────────────────────────┴───────┐   ┌──────────────────┐  │
 │  │ monitoring.worker.ts (Dedicated Worker)    │   │ engine/ (pure TS)│  │
 │  │  MediaPipe FaceLandmarker, HandLandmarker, │   │ ViolationEngine, │  │
 │  │  ObjectDetector → feature extraction →     │   │ calibration math,│  │
 │  │  SignalFrame (numbers only)                │   │ hand classifier  │  │
 │  └────────────────────────────────────────────┘   └──────────────────┘  │
 └─────────────────────────────────────────────────────────────────────────┘
```

- `engine/` has **no** dependency on MediaPipe, DOM, React, or network; it is fully unit-testable with scripted inputs.
- The worker is the only code importing `@mediapipe/tasks-vision`.
- The same `engine/` types are used by the phone companion page (which runs a reduced worker: HandLandmarker + ObjectDetector) and by the screen monitor (screen results enter the engine as `ScreenResult` inputs).

## 2. Core Types (`engine/types.ts`)

```ts
type SignalFrame = {
  t: number; // server-adjusted epoch ms
  source: 'WEBCAM' | 'PHONE_CAMERA';
  face: null | {
    present: boolean;
    yawDeg?: number;
    pitchDeg?: number;
    gaze?: { x: number; y: number };
  };
  hands: null | { state: 'IDLE' | 'WORKING' | 'PHONE' | 'NO_HANDS' };
  phoneDetected: null | boolean; // null = detector not running
  fps: number;
};
type ScreenResult = {
  t: number;
  relevance: 'RELEVANT' | 'IRRELEVANT' | 'UNCERTAIN' | 'ERROR';
  confidence: number;
  category?: string;
};
type TabSignal = { t: number; domain: string }; // P1 browser, host-bound
type PresenceSignal = { t: number; androidPresent: boolean; lockdownAcked: boolean }; // P2
type EngineOutput =
  | { type: 'VIOLATION_STARTED'; event: DistractionEventDraft }
  | { type: 'VIOLATION_ENDED'; id: string; endedAt: number; endReason: ViolationEndReason }
  | { type: 'ALERT'; source: DistractionSource; repeat: number }
  | { type: 'REQUEST_AUTO_PAUSE'; distractionEventId: string }
  | { type: 'REQUEST_AUTO_RESUME' }
  | {
      type: 'STATUS';
      component: MonitoringComponent;
      status: 'OK' | 'LOST' | 'DEGRADED' | 'LOW_FPS';
    };
```

`ViolationEngine` API: `configure(monitoringConfig, calibrationProfile)`, `setFocusActive(boolean, t)`, `pushSignal(frame)`, `pushScreen(result)`, `pushTab(signal)`, `pushPresence(signal)`, `acknowledge(t)`, `tick(t)` → `EngineOutput[]`. Deterministic: same inputs ⇒ same outputs.

### Optional Android pickup input (P2; not the camera or presence input)

After independent privacy and runtime approval, the host may accept fresh, bound eligible-onset/clear transitions, not sensor frames or foreground packages. The host engine alone applies BR-MON-18/19: run one pickup grace clock from onset, emit a normal open/close violation under one stable ID, and retain the start time at onset on confirmation. A presence change is not a pickup. Ignore insufficient, stale or replayed evidence; loss cannot extend a penalty. Discard pending onset on breaks and pauses. On a violation-induced auto-pause observe recovery only; auto-resume only after all open violations close. Stop the affected input on revocation, unpair, manual/technical pause or session end.

Coalesce the same camera/phone episode in either arrival order. Confirmed bound pickup takes precedence over overlapping PHONE_IN_HAND, retaining camera-only coverage and genuinely separate episodes. Promotion must not change the original onset, insert a second logical ID or issue a second initial alert/auto-pause. Metrics use the union of observed intervals; no Android-side grace timer or violation write. The transport, freshness cutoff and promotion contract require [ADR 0023](../adr/0023-android-pickup-runtime.md); existing P1 HAND and P2 disconnection rules remain distinct.

### Screen worker (separate from camera feature extraction)

Use only the consented screen stream. The host checks page eligibility before sampling, passes a transient frame to the change detector and releases its buffers; the worker returns change/no-change, not embeddings or verdicts. While eligible, coalesce changes, heartbeat and fresh confirmation per BR-SCR-01/04. If local inference fails or stalls, indicate heartbeat-only mode with fresh confirmation still available. The cache follows BR-SCR-12; evaluate one last signature with a 60 s TTL, not a retained frame or an approved embedding store. Ignore obsolete generations even if a worker finishes after stop. See [ADR 0021 (proposed)](../adr/0021-local-screen-change-worker.md) before selecting a runtime.

## 3. Feature Extraction (worker)

| Signal        | Method                                                                                                                                                                                                                                          |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Face presence | FaceLandmarker returns ≥ 1 face with detection confidence ≥ 0.5                                                                                                                                                                                 |
| Head pose     | `outputFacialTransformationMatrixes: true` → decompose rotation matrix to yaw/pitch (degrees)                                                                                                                                                   |
| Gaze          | Iris center (landmarks 468/473) relative to eye corner landmarks (33/133, 362/263) and lids (159/145, 386/374) → normalized (x, y) ∈ [0,1] per eye, averaged                                                                                    |
| Hand state    | HandLandmarker (≤ 2 hands) → features: fingertip velocity energy over a 3 s window, hand height in frame, finger curl → nearest-centroid against calibrated `handSamples` (`IDLE`, `PHONE`, `WORKING`); fallback thresholds when not calibrated |
| Phone         | ObjectDetector (EfficientDet-Lite0, COCO) label `cell phone` score ≥ 0.5, run at 2 fps                                                                                                                                                          |

Models (`.task` / `.tflite`) are stored in `apps/web/public/models/` with a `models/manifest.json` (name, version, sha256). The WASM runtime files are copied from `@mediapipe/tasks-vision/wasm` into `public/models/wasm/` at build time. Bumping a model or feature extraction that changes calibration semantics requires incrementing `MONITORING_ENGINE_VERSION` in `@fokuslah/shared` (forces recalibration, BR-MON-15).

## 4. Calibration Math

- **Head bounds:** for each of the 4 extreme positions record median yaw/pitch over the 2 s hold; bounds = min/max; stored with the forward-facing baseline.
- **Gaze bounds:** median gaze (x, y) for TL, TR, BL, BR over 2 rounds; bounds polygon = quadrilateral; "in range" = point inside the quadrilateral expanded by 10% of span (BR-MON-09).
- **Hand samples:** per class, mean feature vector over the recording window (+ variance); classifier = nearest centroid with Mahalanobis-diagonal distance.
- **Benchmark:** run the engine for 15 s with `focusActive = true` but outputs suppressed; pass/fail per BR-MON-17.

## 5. Running While the Tab Is Hidden (required)

Browsers throttle timers and stop `requestAnimationFrame` in hidden tabs. The engine MUST keep processing at ≥ 1 fps (FR-ATT-03). Required implementation, in priority order:

1. **Frame pump not driven by main-thread timers.**
   - Chromium: `MediaStreamTrackProcessor` on the camera track; read `VideoFrame`s from its `ReadableStream` (stream-driven) at the target rate, transfer them to the worker (`postMessage(frame, [frame])`), and `close()` dropped frames.
   - Firefox/Safari: the **worker** owns the tick (`setInterval` inside the worker is not subject to hidden-tab intensive throttling) and posts `grab` messages; the main thread responds with `createImageBitmap(videoElement)` transferred back.
2. **Mini window:** Chromium Document Picture-in-Picture window (FR-ATT-08) keeps a visible document; when open, the frame pump may use the PiP window's `requestAnimationFrame`.
3. **Watchdog:** if effective fps < 1 for 10 s, emit `STATUS LOW_FPS` and suspend camera conditions (no false violations).

Milestone M3 (WP M3-01) starts with a **technical spike** validating (1)–(3) on Chrome, Edge and Firefox (visible, hidden, minimized, other app focused) and records measured fps in §8 of this document before feature work continues.

## 6. Performance Budget

| Item                      | Budget                                                                      |
| ------------------------- | --------------------------------------------------------------------------- |
| Processing rate (visible) | 10 fps target, adaptive down to 5 fps if frame processing > 80 ms           |
| CPU                       | ≤ 25% of one core on a 4-core 2020-era laptop at 10 fps with FACE+GAZE+HAND |
| Model download            | ≤ 15 MB total, cached by the service worker                                 |
| Memory                    | ≤ 300 MB additional                                                         |

Delegate: try `GPU`, fall back to `CPU` on initialization failure; record which in the status.

## 7. Privacy Guarantees (verified by tests)

- No camera-derived data except `DistractionEvent`s and calibration numbers leaves the browser.
- Screen frames leave only via `POST /screen-checks`.
- No frame or landmark is written to IndexedDB, localStorage, Cache Storage, or logs.
- MediaStreams are stopped (`track.stop()`) when the session ends, the user disables monitoring, or the page unloads.

## 8. Spike Results (to be filled in M3-01)

| Browser | Visible fps | Hidden-tab fps | Minimized fps | PiP fps | Notes |
| ------- | ----------- | -------------- | ------------- | ------- | ----- |
| Chrome  | —           | —              | —             | —       | —     |
| Edge    | —           | —              | —             | —       | —     |
| Firefox | —           | —              | —             | n/a     | —     |
