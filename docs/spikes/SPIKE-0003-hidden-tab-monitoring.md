# SPIKE-0003: Can a classic monitoring worker keep face detection running in hidden tabs?

| Field                 | Value                                         |
| --------------------- | --------------------------------------------- |
| Related WP / CR / ADR | M3-01 (spike), M3-03, M3-05; CR-0012, CR-0013 |
| Time box              | 0.5 day                                       |
| Branch                | `spike/m3-01-hidden-tab` (not merged)         |
| Date                  | 2026-12-02                                    |

## 1. Question

Can the web host keep the MediaPipe Face Landmarker running at the monitoring target rate
(`MONITORING_TARGET_FPS`, 10 fps) when the session tab is not the active tab, and which
frame-pump strategy survives background throttling?

Success criterion: a classic worker (esbuild IIFE) loads MediaPipe's IIFE
`vision_bundle.js` via `importScripts` under the production CSP, and no strategy falls
below 1 fps in the hidden, minimized or Mini-window states without losing the face signal.

## 2. Method

- Host: Linux desktop, GNOME/Wayland session, Xwayland present. Two webcams available
  (`/dev/video0`, `/dev/video1`); the harness used the default camera.
- Browsers: Playwright-bundled Chromium 159 (headed, no `--disable-backgrounding-*`
  switches) and Playwright Firefox 159 (headed). No system Chrome or Edge binary exists on
  this host, so Edge could not be measured.
- Assets: `vision_bundle.js` and `wasm/` copied from `@mediapipe/tasks-vision@1.2.3`;
  `face_landmarker.task` (float16, 3.6 MB) fetched once into the gitignored
  `apps/web/public/models/`; the worker was bundled with esbuild to one IIFE.
- Harness: `/[locale]/spike-monitoring` starts a worker, marks the states
  `visible → hidden-tab → minimized → pip → end`, and records frame timestamps, inference
  time, `document.visibilityState` and `document.hasFocus()` per state.
- Strategies: `worker-tick` (worker-owned `setInterval` grab), `raf` (page
  `requestAnimationFrame`), `pip-raf` (`raf` while a Document Picture-in-Picture window is
  open), `processor` (main-thread processor loop).
- Each state ran for 10 s after a short warm-up.

### Environment caveat

On this native Wayland session the browser window is not an X11 client, and neither
`page.bringToFront()` nor CDP `Browser.setWindowBounds({windowState:'minimized'})` made
`document.visibilityState` leave `visible`. Chromium nevertheless applied its background
throttling to `requestAnimationFrame`, which is the effect under test; Firefox did not
throttle `rAF` in the same setup, so its hidden-tab row is inconclusive. The X11/Wayland
minimize and occlusion signals could not be exercised.

## 3. Results

Face Landmarker output: `faceShare ≈ 1` in every measured state on both engines
(the camera saw a face), so the worker and wasm pipeline stayed healthy.

### Chromium 159

| Strategy      | Visible fps | Hidden-tab fps | Minimized fps | PiP fps | Inference | Notes                                     |
| ------------- | ----------- | -------------- | ------------- | ------- | --------- | ----------------------------------------- |
| `worker-tick` | 9.50        | 9.96           | 10.01         | 9.99    | 15–21 ms  | Max gap 101 ms; survived every state      |
| `raf`         | 11.20       | 1.69           | 2.80          | 11.09   | 14–16 ms  | Collapsed when backgrounded               |
| `pip-raf`     | —           | 2.09           | —             | 10.39   | 14–16 ms  | PiP restores `rAF`; hidden tab still dies |
| `processor`   | 7.30        | 7.48           | 7.49          | 7.49    | 14–24 ms  | Runs but below the 10 fps target          |

Document Picture-in-Picture was available and opened in every Chromium run.

### Firefox 159

| Strategy      | Visible fps | Hidden-tab fps | Minimized fps | PiP fps | Notes                                       |
| ------------- | ----------- | -------------- | ------------- | ------- | ------------------------------------------- |
| `worker-tick` | 9.40        | 10.03          | n/a           | n/a     | Max gap 101 ms; worker tick held 10 fps     |
| `raf`         | 11.50       | 11.32          | n/a           | n/a     | No throttling observed (state inconclusive) |

### Edge

Not measurable: no Edge binary is installed and the channel download is not part of this
environment. The classic-worker path is engine-level (Chromium) and is covered by the
Chromium run, but Edge must still be confirmed.

## 4. Conclusion & Recommendation

- **Confirmed:** a classic worker written in TypeScript, bundled with esbuild to one IIFE,
  loads MediaPipe's `vision_bundle.js` with `importScripts`, resolves the self-hosted wasm
  from `/models/wasm`, and runs the Face Landmarker at 10 fps in Chromium 159 and
  Firefox 159 under the page CSP. Confidence: high for Chromium/Firefox loading; medium
  for background throttling because the visibility signal could not be forced on this host.
- **Recommendation:** use a worker-owned tick as the frame pump (M3-03); do not pump from
  `requestAnimationFrame` or the page main thread. Document Picture-in-Picture is a viable
  Mini-window surface whose `rAF` keeps running (M3-05).
- **Escalation:** Edge and the real hidden/minimized/occluded states must be measured on a
  native desktop session (X11/Wayland with a window manager that reports occlusion, or
  Windows/macOS) before M3-01 is marked Done. Until then the table stays partial.

## 5. Follow-ups

- M3-03: adopt the worker + `importScripts` + `wasm-unsafe-eval` CSP pattern and add the
  build step that copies `vision_bundle.js`, `wasm/` and the model into `public/models`.
- M3-05: prototype the Mini window on Document PiP; keep the worker tick as the pump even
  while PiP `rAF` is alive.
- M3-01: repeat on Edge and on a compositor that reports hidden/minimized state; fill the
  remaining cells in [monitoring.md §8](../architecture/monitoring.md#8-spike-results).
