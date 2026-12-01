# ADR 0010: On-Device Attention Monitoring with MediaPipe Tasks Vision

## Context

Phase 1 requires face presence, head position, eye gaze, and hand activity detection from the webcam (and a phone camera via the browser). The product's privacy requirement states camera data must be minimized and permission-based.

## Decision

Run MediaPipe Tasks Vision (`@mediapipe/tasks-vision`: Face Landmarker with iris/transformation matrices, Hand Landmarker, Object Detector for "cell phone") entirely in the browser, inside a Web Worker, with self-hosted model files. Only derived violation events and numeric calibration data are sent to the server. Violation logic is a pure TypeScript engine independent of MediaPipe.

## Consequences

- Camera images never leave the device; no inference cost on the server.
- Performance depends on the user's device; a performance budget and a hidden-tab processing strategy are required (architecture/monitoring.md).
- Android Phase 5 uses MediaPipe Tasks Vision for Android with the same rules.
- The worker is a classic worker that loads MediaPipe with `importScripts` (a module worker cannot load its wasm glue); details in [architecture/monitoring.md](../architecture/monitoring.md) §1 (CR-0012).
- Since CR-0013 the browser runs only the Face Landmarker; hand and held-phone detection run natively on the Android camera companion ([ADR 0022](./0022-native-android-hand-detection.md)).

## Alternatives Considered

- **TensorFlow.js models:** Similar capability, more assembly and fewer ready-made task APIs.
- **Server-side inference:** Violates privacy goals and adds bandwidth and GPU cost.
