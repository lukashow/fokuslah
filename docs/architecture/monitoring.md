# On-Device Monitoring Engine (Web and Android Companion)

> **Authority:** How attention monitoring runs in the browser. Rules: BR-MON-_, BR-SCR-_ in [feature-rules.md](../business/feature-rules.md). Decisions: [ADR 0010](../adr/0010-on-device-attention-monitoring.md), [ADR 0022](../adr/0022-native-android-hand-detection.md) (hand detection on the Android camera companion). Feature: [features/attention-monitoring.md](../features/attention-monitoring.md).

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
 │  │ monitoring.worker.ts (classic Worker)      │   │ engine/ (pure TS)│  │
 │  │  MediaPipe FaceLandmarker (face, head,     │   │ ViolationEngine, │  │
 │  │  gaze) → feature extraction →              │   │ calibration math,│  │
 │  │  SignalFrame (numbers only)                │   │ companion HAND   │  │
 │  └────────────────────────────────────────────┘   └──────────────────┘  │
 └─────────────────────────────────────────────────────────────────────────┘
```

- `engine/` has **no** dependency on MediaPipe, DOM, React, or network; it is fully unit-testable with scripted inputs.
- The worker is the only code importing `@mediapipe/tasks-vision`. It is a **classic** worker that loads MediaPipe's IIFE `vision_bundle.js` with `importScripts` (a module worker fails with `ModuleFactory not set`); wasm URLs are absolute (a relative path is rewritten by the dev server and returns HTTP 500). Writing it in TypeScript and bundling it to one IIFE with esbuild is verified in M3-01, including the production CSP ([SPIKE-0002](../spikes/SPIKE-0002-hand-activity-demo.md) §3.4).
- The hand activity state (BR-MON-20), including its dwell gate, is computed only on the Android camera companion by the pure Kotlin engine `monitoring/hand/` ([architecture/android.md](./android.md) §5a). The web receives the state in `companion:signal`; per-channel readings and glitch counts stay on the phone.
- The screen monitor feeds the same engine (screen results enter it as `ScreenResult` inputs).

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
  hands: null | {
    state: 'WORKING' | 'IDLE' | 'NO_HANDS' | 'PHONE' | 'UNCALIBRATED'; // from companion:signal, computed on the Android companion (BR-MON-20)
    check: 'PENDING' | 'PASS' | 'NO_HANDS' | 'NOISY'; // hand session check, evaluated on the Android companion (BR-MON-23)
  };
  phoneDetected: null | boolean; // raw detector result, display/debug only; null = detector not running
  fps: number;
};
type ScreenResult = {
  t: number;
  observationId: string; // immutable identity; retries reuse it
  generation: number; // live host/share generation at dispatch
  relevance: 'RELEVANT' | 'IRRELEVANT' | 'UNCERTAIN' | 'ERROR';
  confidence: number;
  cached?: boolean; // never evidence of distraction or recovery
};
type TabSignal = { t: number; domain: string; generation: number }; // P1 browser, host-bound
type PresenceSignal = { t: number; androidPresent: boolean; lockdownAcked: boolean }; // Android, behind FEATURE_ENFORCEMENT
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
      hint?: HandHint;
    };
```

`ViolationEngine` API: `configure(monitoringConfig, calibrationProfile)`, `setFocusActive(boolean, t)`, `pushSignal(frame)`, `pushScreen(result)`, `pushTab(signal)`, `pushPresence(signal)`, `acknowledge(t)`, `tick(t)` → `EngineOutput[]`. Deterministic: same inputs ⇒ same outputs.

The host injects the adjusted clock, event-ID factory and owner-scoped domain matcher. It calls `setFocusActive(false, effectiveTime, reason)` on break, manual/technical pause or end; a violation-driven auto-pause remains a focus interval. `setScreenEligible` starts or invalidates a live evidence generation. Dispatchers capture `screenGeneration` before asynchronous work and return that generation with the result; callbacks from an old share or before a pause cannot count after resume. A tab is compared immediately, not retained. The controller owns consent, capture, transport, and explicit resume; none run inside the engine.

### Optional Android pickup input (P2; not the camera or presence input)

After independent privacy and runtime approval, the host may accept fresh, bound eligible-onset/clear transitions, not sensor frames or foreground packages. The host engine alone applies BR-MON-18/19: run one pickup grace clock from onset, emit a normal open/close violation under one stable ID, and retain the start time at onset on confirmation. A presence change is not a pickup. Ignore insufficient, stale or replayed evidence; loss cannot extend a penalty. Discard pending onset on breaks and pauses. On a violation-induced auto-pause observe recovery only; auto-resume only after all open violations close. Stop the affected input on revocation, unpair, manual/technical pause or session end.

Coalesce the same camera/phone episode in either arrival order. Confirmed bound pickup takes precedence over overlapping PHONE_IN_HAND, retaining camera-only coverage and genuinely separate episodes. Promotion must not change the original onset, insert a second logical ID or issue a second initial alert/auto-pause. Metrics use the union of observed intervals; no Android-side grace timer or violation write. The transport, freshness cutoff and promotion contract require [ADR 0024](../adr/0024-android-pickup-runtime.md); existing P1 HAND and P2 disconnection rules remain distinct.

### Screen worker (separate from camera feature extraction)

Use only the consented screen stream (browser-only mode only, CR-0024; there is no bound mode). The host passes a transient frame to the change detector and releases its buffers; the worker returns change/no-change, not embeddings or verdicts. While eligible, coalesce changes, heartbeat and fresh confirmation per BR-SCR-01/04. If local inference fails or stalls, indicate heartbeat-only mode with fresh confirmation still available. The cache follows BR-SCR-12; evaluate one last signature with a 60 s TTL, not a retained frame or an approved embedding store. Ignore obsolete generations even if a worker finishes after stop. [ADR 0021](../adr/0021-local-screen-change-worker.md) selects Transformers.js for loopback evaluation; production model staging requires privacy, redistribution and device review.

## 3. Feature Extraction (web worker: face; Android companion: hands and phone)

| Signal                         | Method                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Face presence                  | FaceLandmarker returns ≥ 1 face with detection confidence ≥ 0.5                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Head pose                      | `outputFacialTransformationMatrixes: true` → decompose rotation matrix to yaw/pitch (degrees)                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Gaze                           | Iris center (landmarks 468/473) relative to eye corner landmarks (33/133, 362/263) and lids (159/145, 386/374) → normalized (x, y) ∈ [0,1] per eye, averaged                                                                                                                                                                                                                                                                                                                                                                                |
| Hand state (Android companion) | HandLandmarker (`HAND_NUM_HANDS`, `VIDEO` mode, `HAND_MIN_DETECTION_CONFIDENCE` / `HAND_MIN_PRESENCE_CONFIDENCE` / `HAND_MIN_TRACKING_CONFIDENCE`) → One Euro filter → proximity tracking → per hand, similarity transform on palm landmarks 0, 1, 5, 9, 13, 17 → **hand travel** and **finger motion** in palm widths per second → thresholds from `handSamples`, hysteresis and dwell → `WORKING` / `IDLE` / `NO_HANDS` (BR-MON-20). No usable calibration → `UNCALIBRATED` instead of `WORKING`/`IDLE`; there are no fallback thresholds |
| Phone (Android companion)      | ObjectDetector (EfficientDet-Lite0 **int8**, COCO, **CPU delegate**), score floor `PHONE_SCORE_PREFILTER`; `cell phone` filtered in code (not `categoryAllowlist`); held + confirmed per BR-MON-10 → `PHONE`; every `PHONE_DETECT_INTERVAL_MS` only while a hand is visible (FR-ATT-13)                                                                                                                                                                                                                                                     |

Web models (`.task`; only the Face Landmarker) are staged into `apps/web/public/models/face-v1/` with a `manifest.json` (name, version, sha256); the WASM runtime files live under `face-v1/wasm/`. Staging is local-only and never downloads anything: `pnpm --filter @fokuslah/web stage:face <path-to-face_landmarker.task>` copies the model and the pinned `@mediapipe/tasks-vision/wasm` runtime. The model directory is gitignored; the production Web image copies the staged directory from the build context (see `deploy/README.md`), so a release image without it fails the build instead of silently serving a 404. The Hand Landmarker and the int8 Object Detector are bundled in the Android APK (`assets/models/`). Bumping a model or feature extraction that changes calibration semantics — on the web or in the Android hand engine — requires incrementing `MONITORING_ENGINE_VERSION` in `@fokuslah/shared` (forces recalibration, BR-MON-15).

## 4. Calibration Math

- **Head bounds:** for each of the 4 extreme positions record median yaw/pitch over the 2 s hold; bounds = min/max; stored with the forward-facing baseline. A 5 s pre-start, a 0.5 s settle between points and a 5 s break between the head and gaze parts keep poses from bleeding together.
- **Gaze bounds:** median gaze (x, y) for TL, TR, BL, BR over one pass; bounds polygon = quadrilateral; "in range" = point inside the quadrilateral expanded by 10% of span (BR-MON-09).
- **Hand samples:** two phases (still, working) per BR-MON-21; per channel (`translation`, `articulation`) store `noise` (p90 still), `noiseHigh` (p99 still) and `work` (p50 working), plus `quality` and `fps`. Thresholds are derived at runtime (BR-MON-20), so changing `HAND_THRESHOLD_FACTOR` needs no recalibration. Calibrate with typing or fast writing: slow handwriting overlaps the still phase and fails the gate.
- **Hand session check:** no benchmark for `HAND`. The Android companion evaluates each check window as BR-MON-23 (a) anchors it: the `NO_HANDS` share, and per channel the `HAND_SESSION_CHECK_NOISE_PERCENTILE` of its readings against `HAND_SESSION_CHECK_MAX_NOISE_RATIO × noiseHigh`. It reports the result as `handCheck` in `companion:signal` (engine: `hands.check`); the engine suspends `HAND_IDLE` while the result is `NO_HANDS` or `NOISY`. Readings never leave the device. The companion starts a window only when it reconnects, loads a new calibration, or receives `companion:check-reset` from the host, which sends it at session start or binding, after each break or pause, and when a host-side HAND suspension ends.
- **Companion calibration:** the companion loads `handSamples` from `companion:hand-profile` or an on-phone calibration and reports new results with `companion:calibration`; the host's `MonitoringController` tracks per companion whether a usable calibration is loaded (BR-MON-15, BR-MON-22).
- **Benchmark (FACE/GAZE):** run the engine for `CALIBRATION_BENCHMARK_SECONDS` with `focusActive = true` but outputs suppressed; pass/fail per BR-MON-17.

## 5. Running While the Tab Is Hidden (required)

Browsers throttle timers and stop `requestAnimationFrame` in hidden tabs. The engine MUST keep processing at ≥ 1 fps (FR-ATT-03). Required implementation, in priority order:

1. **Frame pump not driven by main-thread timers.**
   - Chromium: `MediaStreamTrackProcessor` on the camera track; read `VideoFrame`s from its `ReadableStream` (stream-driven) at the target rate, transfer them to the worker (`postMessage(frame, [frame])`), and `close()` dropped frames.
   - Firefox/Safari: the **worker** owns the tick (`setInterval` inside the worker is not subject to hidden-tab intensive throttling) and posts `grab` messages; the main thread responds with `createImageBitmap(videoElement)` transferred back.
2. **Mini window:** Chromium Document Picture-in-Picture window (FR-ATT-08) keeps a visible document; when open, the frame pump may use the PiP window's `requestAnimationFrame`.
3. **Watchdog:** if effective fps < 1 for 10 s, emit `STATUS LOW_FPS` and suspend camera conditions (no false violations).

Milestone M3 (WP M3-01) starts with a **technical spike** validating (1)–(3) on Chrome, Edge and Firefox (visible, hidden, minimized, other app focused) and records measured fps in §8 of this document before feature work continues.

## 6. Performance Budget

| Item                      | Budget                                                                                                                                                               |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Processing rate (visible) | 10 fps target, adaptive down to 5 fps if frame processing > 80 ms                                                                                                    |
| CPU                       | ≤ 25% of one core on a 4-core 2020-era laptop at 10 fps with FACE+GAZE                                                                                               |
| Model download            | ≤ 15 MB total, cached by the service worker                                                                                                                          |
| Memory                    | ≤ 300 MB additional                                                                                                                                                  |
| Phone detection           | Android companion only, at most every `PHONE_DETECT_INTERVAL_MS`; ≈ 258 ms per call was measured on a laptop CPU in the prototype; phone timing is measured in M8-06 |

Delegate: try `GPU`, fall back to `CPU` on initialization failure; record which in the status. Exception: the int8 ObjectDetector on the Android companion always uses `CPU`.

Model budget (web): FaceLandmarker ≈ 3.7 MB (not measured), within the 15 MB budget. The Android APK bundles HandLandmarker float16 ≈ 7.5 MB and ObjectDetector int8 ≈ 4.6 MB (CR-0013); their on-device cost is measured in M8-06.

## 7. Privacy Guarantees (verified by tests)

- No camera-derived data leaves the capturing device except: `DistractionEvent`s, calibration numbers (`handSamples`, bounds), and from the camera companion its hand state and check result, `phoneDetected`, `fps` and device label (FR-ATT-09, FR-ATT-15).
- Screen frames leave only via `POST /screen-checks`.
- No frame or landmark is written to IndexedDB, localStorage, Cache Storage, or logs.
- MediaStreams are stopped (`track.stop()`) when the session ends, the user disables monitoring, or the page unloads.

## 8. Spike Results (partially filled in M3-01)

Measured on the [SPIKE-0003](../spikes/SPIKE-0003-hidden-tab-monitoring.md) harness (10 s per
state, Face Landmarker float16, worker-owned tick vs page `rAF`). The host was a Wayland
desktop where `document.visibilityState` stayed `visible` after tab switches and CDP
minimize; Chromium still throttled `rAF`, Firefox did not. Edge has no binary on that host,
so its row is still empty.

| Browser | Visible fps | Hidden-tab fps               | Minimized fps               | PiP fps   | Notes                                                                                 |
| ------- | ----------- | ---------------------------- | --------------------------- | --------- | ------------------------------------------------------------------------------------- |
| Chrome  | 9.5–11.2    | 1.7 (`rAF`) / 10.0 (worker)  | 2.8 (`rAF`) / 10.0 (worker) | 10.4–11.1 | Chromium 159; worker tick ignores throttling, `rAF` collapses, PiP restores `rAF`     |
| Edge    | —           | —                            | —                           | —         | Not installed on the measurement host; still to confirm                               |
| Firefox | 9.4–11.5    | 10.0 (worker) / 11.3 (`rAF`) | n/a                         | n/a       | Firefox 159; `rAF` was not throttled in this setup, so the hidden row is inconclusive |

**Browser-only pipeline:** mode and versioned consent → live share and eligible focus → encode one transient candidate → veto that exact candidate → dispatch those same bytes only if allowed. Recheck generation at worker completion, dispatch and result application. Privacy Pause invalidates pending work before the next sample; retain only the native track, not stale visual evidence (ADR 0029).

**Current M4-04 staging boundary:** The browser-only host starts no sampler or tab observer. The API independently rejects uploads for a session carrying browser-only consent; deploying files alone cannot open either gate. Before enabling checks, pair the staged vision export with offline text projections in the same validated space, verify reference pairs and threshold on held-out fixtures, and wire the worker's exact-candidate `CLEAR`/`SENSITIVE`/`UNAVAILABLE` reply into the upload gate. A timeout, cancellation, worker failure or mismatch is not clearance. Keep both client and API blocks until release review.

**Bound v1 change evaluation:** [ADR 0031](../adr/0031-model-free-screen-change.md) separates synthetic exact MAE from the proposed non-image scheduler. No new unbound probe. Use the existing host generation, eligibility witness, cadence and cancellation; exact grids are never production baselines. If the worker/canvas is unavailable, use eligible bound heartbeat-only.
