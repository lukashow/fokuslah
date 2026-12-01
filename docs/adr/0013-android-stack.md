# ADR 0013: Android Application Stack

## Context

Phase 2 requires an Android companion for app and notification enforcement; Phase 5 a full native app. The scaffold has placeholder Kotlin files outside any Gradle source set and no dependency choices.

## Decision

Kotlin with Jetpack Compose (Material 3), MVVM (ViewModel + StateFlow), Hilt for DI, the generated Kotlin SDK (Retrofit + OkHttp + kotlinx.serialization), Room for local persistence, DataStore (tokens encrypted with Tink + Keystore), WorkManager, FCM, Socket.IO Java client, CameraX + ML Kit barcode scanning. A single `:app` module with the standard `src/main/java` layout; versions in a Gradle version catalog.

## Consequences

- Scaffold Kotlin files are moved into the `app` module source sets.
- Firebase project configuration (`google-services.json`) is required for FCM and kept out of the repository.
- From Phase 1 the app also uses CameraX and MediaPipe Tasks Vision for Android as the hand-detection camera companion ([ADR 0022](./0022-native-android-hand-detection.md)).

## Alternatives Considered

- **Koin + Ktor:** Lighter DI and a Kotlin-first HTTP client, but would require a different SDK generator library.
- **Multi-module Gradle project:** Better isolation but unnecessary complexity at the current size.
