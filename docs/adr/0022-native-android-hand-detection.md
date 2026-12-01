# ADR 0022: Native Android hand detection for the camera companion

**Status: ACCEPTED** with [CR-0013](../change-requests/CR-0013-android-hand-companion.md) on 2026-12-01 (approval of CR-0013 decision 12 covers the dependencies below).

## Context

[ADR 0010](./0010-on-device-attention-monitoring.md) runs all attention monitoring in the browser, including hand activity and held-phone detection on the webcam host and on a phone browser companion. CR-0013 moves hand detection to a phone running the Fokuslah! Android app and removes it from the web app, so the web worker only runs face/gaze. The Android stack ([ADR 0013](./0013-android-stack.md)) had no camera inference before Phase 5.

## Decision

- The Android app is the only `HAND` source in Phase 1. It captures frames with **CameraX** (`androidx.camera:*`, `ImageAnalysis`) and runs **MediaPipe Tasks Vision for Android** (`com.google.mediapipe:tasks-vision`): Hand Landmarker and Object Detector (int8 EfficientDet-Lite0, CPU delegate) for `cell phone`. Model files are bundled in the APK; the app makes no request to fetch models.
- The hand engine (filtering, proximity tracking, motion channels, thresholds, dwell, calibration quality, held-phone confirmation, hand session check) is pure Kotlin in `monitoring/hand/`, tested on the JVM with the prototype's ported cases. There is no TypeScript hand engine.
- While it is the camera companion the app runs a foreground service of type `camera` and keeps its companion screen on.
- The wire protocol to the web host (`companion:*` events) is unchanged from CR-0012; the host still runs the violation state machine in TypeScript.

## Consequences

- Camera frames, images and landmarks never leave the phone (PRV rules unchanged); the web app loads only the face model, reducing its download and CPU budget.
- iOS users have no hand detection in Phase 1; a browser companion page remains a documented backup plan.
- Hand engine thresholds must equal `packages/shared/src/constants/limits.ts`; a JVM test compares them with `packages/shared/src/constants/limits.generated.json`, produced by `pnpm generate` (android-app FR-AND-11).
- Google Play review covers the camera foreground service in the Phase 1 release.
- Camera availability depends on Android background-camera rules (foreground service type `camera`, Android 14 FGS types); battery and thermal impact is measured in M8-06.

## Alternatives Considered

- **Keep the browser companion page:** works on iOS and needs no install, but keeps a second MediaPipe pipeline in the web app and depends on mobile-browser wake-lock and background limits.
- **Run the TypeScript engine in an Android WebView:** one engine for both, but adds a JS runtime bridge to every frame and complicates testing; rejected because the web no longer needs a hand engine.
- **ML Kit pose/object APIs:** no hand landmarks with the detail the motion channels need.
