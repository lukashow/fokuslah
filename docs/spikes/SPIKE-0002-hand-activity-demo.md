# SPIKE-0002: Can webcam hand landmarks reliably tell "working" from "idle" and "holding a phone"?

| Field                 | Value                                                                                                                                                                                                                                                                                                  |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Related WP / CR / ADR | M3-02, M3-03, M3-04 · [CR-0012](../change-requests/CR-0012-hand-activity-monitoring.md) · [ADR 0010](../adr/0010-on-device-attention-monitoring.md)                                                                                                                                                    |
| Time box              | 2026-11-25 → 2026-11-30 (done before this repository's M0; recorded retroactively)                                                                                                                                                                                                                     |
| Branch                | None in this repository. Prototype lives in the team's separate `Hand-Activity-Monitor` repository (`web/`), commit `71284cd` (2026-12-01); it is never merged here. The earlier `9903176` predates the tracking fix in §3.4 and its five regression tests, and carries 57 Vitest cases rather than 62 |
| Date                  | 2026-12-01                                                                                                                                                                                                                                                                                             |

## 1. Question

Using only `@mediapipe/tasks-vision` in the browser, can we classify each moment as **working / idle / no hands / holding a phone** robustly enough to drive `HAND_IDLE` and `PHONE_IN_HAND` (BR-MON-10, BR-MON-11)?

Success criterion: on a real laptop webcam, after a short per-user calibration, a motionless hand reads as idle, normal typing and writing read as working, a held phone is detected while a phone lying on the desk is not, and the verdict does not flicker.

## 2. Method

- **Prototype:** Vite 8 + React 19 + TypeScript, `@mediapipe/tasks-vision` 1.2.3. Pure decision logic in `web/src/lib/` (no DOM/React), 62 Vitest cases with a deterministic synthetic hand-motion generator (`__fixtures__/synthetic.ts`).
- **Hand model:** HandLandmarker `float16` (`hand_landmarker.task`, ~7.5 MB), `runningMode: VIDEO`, `numHands: 2`, `minHandDetectionConfidence: 0.6`, GPU delegate with CPU fallback.
- **Phone model:** ObjectDetector EfficientDet-Lite0 (~4.6 MB), COCO label `cell phone`.
- **Environment:** Windows laptop, built-in webcam at 960×540, real frame rate 15.6–49.9 fps across sessions (not the 30 fps measured on a blank canvas, which omits hand-tracking work). Chrome/Edge. **No phone run happened:** a LAN HTTPS dev server was prepared on 2026-11-30, but the phone never loaded the page — the host had two inbound `Block` firewall rules for Node on the Public network profile. That scaffolding has since been removed from the prototype, so reproducing a phone test means setting it up again.
- **Measurements:** per-calibration exports (CSV/JSON: noise floor, working level, threshold, separation, sample counts, fps) across several sessions with notes ("fast English writing", "writing Chinese", "side view"); in-page replays of the real modules with scripted state sequences; four public photos of hand-held phones for the detector.

## 3. Results

### 3.1 Motion signal

| Scenario                                                                                                                                                                                                                   | Measurement                                                                                                                                 | Notes                                                                                                                                                                                                                 |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Raw landmark jitter, hand motionless (**synthetic**)                                                                                                                                                                       | 1.12 palm widths/s                                                                                                                          | Higher than the original fixed threshold 0.45 → "always moving". Detector jitter dominates small motions. Real-webcam equivalents are the _filtered_ noise floors in §3.2 (0.16–0.47 in good sessions)                |
| One Euro filter on normalized coordinates (`minCutoff` 1.0, `beta` 4.0, `dCutoff` 1.0), **synthetic**                                                                                                                      | still 1.12 → 0.15; separation 1.4× → 7.5×                                                                                                   | Real motion attenuated ~30%. Filtering is mandatory. These are the figures the committed suite reproduces (it asserts > 6×); an earlier generator gave 0.86 → 0.11 and 2.9× → 21.7×, so quote these rather than those |
| Mean vs median of the 21 per-landmark displacements, 3 landmarks mis-estimated                                                                                                                                             | mean 1.32 (false "moving"), median 0.00                                                                                                     | Outlier robustness matters (self-occlusion)                                                                                                                                                                           |
| Any magnitude statistic (p50, p75, p90) for writing vs still                                                                                                                                                               | ~1.0–1.2×                                                                                                                                   | Raising the percentile does not help; p90 also breaks outlier immunity                                                                                                                                                |
| **Motion decomposition** (2-D similarity transform fitted to palm landmarks 0,1,5,9,13,17 → _hand travel_ = palm translation, _finger motion_ = per-finger residual after dropping the largest residual, max over fingers) | Wave: travel separation 25.9× (vs 7.5× for p-metric). Thumb-only scrolling: detected (p-metric missed it). 1 / 3 bad landmarks: 1.0× / 1.2× | The two channels must be compared **each against its own threshold** (OR). Merging them into one scalar cut wave separation from 25.9× to 3.7×                                                                        |
| Hysteresis ±15% + minimum dwell 0.5 s                                                                                                                                                                                      | Reading oscillating ±0.06 around the threshold for 5 s: 149 flips → 0; real sustained motion still switches in 0.53 s                       | Required against flicker                                                                                                                                                                                              |
| Presence                                                                                                                                                                                                                   | "No hand" verdict latency 6.83 s (10 s window) → 0.33 s (instant presence + 0.3 s dropout grace)                                            | Presence is per frame; only activity needs time aggregation                                                                                                                                                           |

### 3.2 Calibration (real webcam)

| Session                                       | Hand travel noise → work                                                                                                            | Finger motion noise → work | Quality                                                                        |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | -------------------------- | ------------------------------------------------------------------------------ |
| Default thresholds, no calibration            | still noise floor 0.18–1.48 across sessions (the 1.48 is the invalid "writing Chinese" record below; valid sessions span 0.16–0.47) | —                          | Fixed thresholds are meaningless across cameras/lighting                       |
| "Fast English writing" (16 fps)               | 0.16 → 0.67 (4.2×)                                                                                                                  | 0.33 → 1.82 (5.6×)         | good                                                                           |
| Front view 2026-11-30 (49.9 fps)              | 0.32 → 2.63 (8.2×)                                                                                                                  | 0.47 → 2.39 (5.1×)         | good                                                                           |
| "Writing Chinese" as the calibration activity | 1.48 → 0.33 (0.2×)                                                                                                                  | 1.00 → 0.78                | bad — hand moved during the still phase; the self-check now reports this cause |
| Side view, before the tracking fix (16.9 fps) | 9.68 → 0.20                                                                                                                         | 7.95 → 1.11                | bad — see 3.4                                                                  |

Threshold model: `threshold = noise + k × (work − noise)` per channel, where noise = p90 of still samples, work = p50 of working samples, floored at 1.05 × p99 of still samples. Measured usable ceilings for `k`: **writing Chinese ≤ 0.35**, writing English ≤ 0.5. Writing Chinese cannot be used _as_ the calibration activity: its working level is expected to sit too close to the noise floor (the prototype author's reasoning, not measured; the one measured Chinese-writing calibration failed because the hand moved during the still phase); calibrate with typing or fast writing, then `k` covers slower writing.

### 3.3 Phone detection

| Configuration       | Black phone        | Phone call         | White phone                              |
| ------------------- | ------------------ | ------------------ | ---------------------------------------- |
| int8 + GPU delegate | —                  | —                  | — (outputs were "bird 17%", "bench 17%") |
| float16 + GPU       | remote 47% ✗       | cell phone 22%     | cell phone 10%                           |
| float16 + CPU       | remote 47% ✗       | cell phone 20%     | cell phone 10%                           |
| **int8 + CPU**      | **cell phone 68%** | **cell phone 75%** | cell phone 32%                           |

- **int8 + GPU produces garbage.** The object detector must run int8 on the CPU delegate.
- CPU inference ≈ 258 ms per call, independent of input size (the model resizes to 320×320). It must run in a worker; main-thread blocking dropped from 258 ms to 1.1 ms.
- Real scores for a held phone can be ~0.3, below the 0.5 in BR-MON-10.
- A phone lying on the desk must not count: "held" = intersection over the **smaller** box ≥ 0.12 between phone box and hand box, or the palm centre (landmark 9) inside the phone box padded by 25%. IoU is unsuitable (size mismatch).
- Temporal confirmation: held after two consecutive detections (confirm 0.4 s at a 500 ms detection interval, ≈ 0.8 s); released after 1.5 s without a sighting.
- Cost control: run only while a hand is visible, ≈ 2 Hz.

### 3.4 Tracking and worker pitfalls

| Scenario                                                                 | Measurement                                                                                                                              | Notes                                                                                                                                                                                                                |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Two hands adjacent, matched frame-to-frame by MediaPipe handedness label | False motion ≈ 19 palm widths/s at 17 fps (label swaps)                                                                                  | Fixed by greedy nearest-centroid matching between frames + rejecting implied speed > 25 palm widths/s as a glitch (real fast wave ≈ 15). Regression test must step at 1/17 s, otherwise the speed gate hides the bug |
| Module worker loading MediaPipe                                          | `ModuleFactory not set`                                                                                                                  | Emscripten glue needs `importScripts` → classic worker loading the IIFE `vision_bundle.js`                                                                                                                           |
| Classic worker under the bundler's dev server                            | `Cannot use import statement outside a module`; `?import` suffix → HTTP 500                                                              | Worker must not go through the dev-server module pipeline; absolute URLs for wasm                                                                                                                                    |
| Camera on a phone over `http://192.168.x.x`                              | Not observed — a plain-HTTP LAN origin is not a secure context, so the dev server was moved to HTTPS before any phone test was attempted | Companion testing needs HTTPS in development. The phone test itself never ran: the host firewall blocked inbound Node (see §2)                                                                                       |

### 3.5 Not measured

- Frame rate and detection rate on a phone (companion page).
- Side-view sensitivity after the tracking fix (the bad side-view numbers above were caused by the label-swap bug; whether side view separates well enough is still unknown).
- Hidden-tab / minimized processing (M3-01 question) — the prototype used `requestAnimationFrame` on the main thread.
- Combined budget with FaceLandmarker (CPU, memory). Model total would be ≈ 7.5 + 4.6 + FaceLandmarker (≈ 3.7, not measured) ≈ 15.8 MB against the 15 MB budget.

## 4. Conclusion & Recommendation

**Answer: yes, with per-user calibration — confidence medium** (one laptop, one user, front view; English writing and typing reliable; Chinese handwriting borderline; phone side view unverified).

The documented approach (3 features + nearest-centroid over `IDLE`/`PHONE`/`WORKING` samples) is untested, while the prototype's approach is validated on real hardware. Recommended next step: **change request** [CR-0012](../change-requests/CR-0012-hand-activity-monitoring.md) to adopt the prototype's method (two-channel thresholds, held-phone rule, two-phase calibration) and record the implementation constraints (CPU int8 detector, classic worker, self-hosted models). Port `web/src/lib/` logic and its tests into `apps/web/features/attention-monitoring/engine/` in M3; do not port the prototype's React UI, localStorage history, or its time-aggregation verdict (`judge`/`ActivityTracker`), which the ViolationEngine replaces.

## 5. Follow-ups

- CR-0012 (proposed together with this record; it also folds in a later review of this record against the prototype code).
- M3-01 spike: hidden-tab frame pump **and** whether an esbuild-built classic worker (TypeScript source) loads `vision_bundle.js` via `importScripts` in Chrome, Edge and Firefox.
- M3-04: measure companion fps and side-view separation on at least one Android and one iOS phone before committing the companion's default camera placement.
  - 2026-12-01 (CR-0013): these phone measurements moved to M8-06 and are taken with the native Android app on at least two Android phones; no iOS phone.
  - 2026-12-03 (M8-06 real device, Xiaomi 2406APNFAG, Android 15): side-view calibration reaches GOOD at ~17 fps; phone detection scores range 0.17–0.59 with occasional false positives at certain angles; MediaPipe bitmap lifecycle bug discovered (`BitmapImageBuilder(bitmap).build()` → `mpImage.close()` recycles the underlying bitmap, crashing the subsequent phone detector copy — fixed by pre-copying before `detectHands()`). One device tested so far; second device pending.
- Model budget check once FaceLandmarker is added (§3.5).
- Prototype backlog worth keeping for later (not in CR-0012): temporal correlation / 1–6 Hz band-pass to catch Chinese handwriting; treating a hand lost mid-frame as a dropout rather than absence; head-pose fusion (already covered by FACE/GAZE and BR-MON-11 suppression).
