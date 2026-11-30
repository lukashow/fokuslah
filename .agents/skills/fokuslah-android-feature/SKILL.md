---
name: fokuslah-android-feature
description: Use when building or changing the Fokuslah! Android app in apps/android (Kotlin, Jetpack Compose, Hilt, generated Kotlin SDK) — repositories, ViewModels, Compose screens, services, icons, strings, and JVM/instrumented tests.
---

# Build Android functionality

Authority: `docs/architecture/android.md`, `docs/features/android-app.md`, ADR 0013, ADR 0019 (icons).

## Rules

- Layers: `data/` (SDK client, realtime, Room/DataStore, repositories) → `domain/` (models, use cases, ports of shared logic) → `ui/<domainkey>/` (Compose screens + ViewModels with `StateFlow`). UI never calls the SDK directly.
- HTTP only via the generated Kotlin SDK (`packages/sdk/kotlin`); regenerate with `pnpm generate` and a Gradle build — never write DTOs for API payloads.
- Ports of shared logic (`computeSessionMetrics`, enforcement allowed set) must pass the JSON vectors from `packages/shared/src/domain/__fixtures__/`.
- Icons: `painterResource(R.drawable.ic_tabler_<name>)`; new icons → add to `packages/ui/src/icons/registry.ts` then `pnpm generate:icons` (separate commits).
- Strings in `res/values`, `values-ms`, `values-zh-rCN` (snake_case keys).
- Permissions/services exactly as `architecture/android.md` §6; prominent disclosure before Accessibility/Notification access. New permissions need approval.
- Secrets (`google-services.json`, keystores) are never committed.

## Commit sequence

domain model/logic + JVM test → repository + MockWebServer test → ViewModel + Turbine test → Compose screen → navigation wiring → strings (3 locales) → instrumented test.

## Verify

`cd apps/android && ./gradlew :app:testDebugUnitTest :app:lint :app:assembleDebug`; `:app:connectedDebugAndroidTest` when an emulator is available (otherwise report as not run).
