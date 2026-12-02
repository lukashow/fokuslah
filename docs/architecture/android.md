# Android Architecture

> **Authority:** Structure of `apps/android` and the Kotlin SDK integration. Decisions: [ADR 0013](../adr/0013-android-stack.md), [ADR 0022](../adr/0022-native-android-hand-detection.md). Features: [android-app.md](../features/android-app.md), [enforcement.md](../features/enforcement.md).

## 1. Stack

Kotlin 2.x, Jetpack Compose (Material 3), MVVM with `ViewModel` + `StateFlow`, Hilt (DI), Coroutines/Flow, generated Kotlin SDK (Retrofit 2 + OkHttp + kotlinx.serialization), Room (P5 cache, P1 intercept queue), DataStore (preferences + encrypted tokens via Tink AEAD), WorkManager (periodic sync, habit reminders in P5), Firebase Cloud Messaging, Socket.IO Java client, CameraX (P1 camera companion; lockdown QR) + ML Kit Barcode Scanning (lockdown QR), MediaPipe Tasks Vision Android (P1 hand and phone detection; P5 face/gaze), Media3 ExoPlayer (P5 music), Vico (P5 charts), LiveKit Android SDK (P5 rooms). All versions in `gradle/libs.versions.toml`.

Icons: Tabler icons as generated VectorDrawables `res/drawable/ic_tabler_<name>.xml` produced by `pnpm generate:icons` from the shared registry (`packages/ui/src/icons/registry.ts`) and the local `@iconify-json/tabler` set ([ADR 0019](../adr/0019-offline-icons-and-assets.md)). Do not hand-edit them and do not add Compose icon libraries or `material-icons-extended`.

P2 local usage charts, if cleared under PRV-05, use existing Compose primitives; Vico remains P5. The optional widget renderer is undecided ([ADR 0023, proposed](../adr/0023-android-status-widget.md)); the pickup runtime/relay is also undecided ([ADR 0024, proposed](../adr/0024-android-pickup-runtime.md)). Neither proposal adds an approved dependency.

## 2. Gradle Layout

```text
apps/android/
├── settings.gradle.kts            # includes :app; includeBuild("../../packages/sdk/kotlin") for the SDK
├── build.gradle.kts
├── gradle/libs.versions.toml
├── gradle.properties
└── app/
    ├── build.gradle.kts           # namespace com.stuckqueuevalley.fokuslah
    ├── google-services.json       # NOT committed (CI secret); a placeholder for debug documented in README
    └── src/
        ├── main/
        │   ├── AndroidManifest.xml
        │   ├── java/com/stuckqueuevalley/fokuslah/
        │   │   ├── FokuslahApp.kt               # @HiltAndroidApp
        │   │   ├── MainActivity.kt              # single-activity Compose host + deep links
        │   │   ├── di/                          # Hilt modules (network, storage, database, dispatchers)
        │   │   ├── data/
        │   │   │   ├── api/                     # SDK client factory, auth interceptor, token authenticator
        │   │   │   ├── realtime/                # Socket.IO client wrapper → Flows of typed events
        │   │   │   ├── local/                   # Room database, DAOs, entities; DataStore sources
        │   │   │   └── repository/              # <Domain>Repository implementations
        │   │   ├── domain/
        │   │   │   ├── model/                   # app models (mapped from SDK models when needed)
        │   │   │   ├── enforcement/             # allowed-set resolution (port of shared logic)
        │   │   │   ├── productivity/            # P5 metrics port
        │   │   │   ├── monitoring/hand/         # pure Kotlin hand engine (BR-MON-10, 20, 21, 23), JVM-tested
        │   │   │   └── usecase/
        │   │   ├── service/
        │   │   │   ├── FokuslahAccessibilityService.kt
        │   │   │   ├── FokuslahNotificationListener.kt
        │   │   │   ├── FokuslahMessagingService.kt     # FCM (enforcement sync, Companion Offers)
        │   │   │   ├── CameraCompanionService.kt       # P1 foreground service, type camera
        │   │   │   └── FocusTimerService.kt            # P5 foreground service
        │   │   ├── camera/                      # CameraX ImageAnalysis + MediaPipe Hand Landmarker / Object Detector
        │   │   └── ui/
        │   │       ├── theme/
        │   │       ├── navigation/
        │   │       ├── auth/, companion/, lockdown/, permissions/, allowlist/, status/, block/, settings/   # P1 companion
        │   │       └── <domainkey>/ …                                                         # P5
        │   ├── assets/models/ (bundled MediaPipe hand landmarker and int8 object detector)
        │   └── res/ (values, values-ms, values-zh-rCN, xml/accessibility_service_config.xml)
        ├── test/java/…            # JVM unit tests
        └── androidTest/java/…     # instrumented tests (AndroidTest)
```

The scaffold folders `apps/android/{data,domain,ui,di,tests}` at the app root are moved into `app/src/main/java/...` and `app/src/test|androidTest`.

The P2 profile editor belongs to the enforcement repository/UI. The widget and tile consume a read-only projection of the status repository, not a second session engine. Keep any privacy-cleared usage query in the local UI data path, outside Room, SDK serializers and the intercept upload queue.

## 3. Kotlin SDK (`packages/sdk/kotlin`)

- Standalone Gradle build (JVM library) applying `org.openapi.generator`: `generatorName = "kotlin"`, `library = "jvm-retrofit2"`, `serializationLibrary = "kotlinx_serialization"`, `useCoroutines = true`, `enumUnknownDefaultCase = true`, packages `com.stuckqueuevalley.fokuslah.sdk.{api,model,infrastructure}`, input `../../contracts/openapi.json`, output `build/generated/openapi`.
- Generated sources are added to the main source set; nothing generated is committed. A thin hand-written `FokuslahSdk.kt` (outside generated dirs) exposes a factory taking `OkHttpClient` and base URL.
- Android consumes it via composite build (`includeBuild`) and `implementation("com.stuckqueuevalley.fokuslah:sdk")`.

## 4. Networking & Auth

- OkHttp interceptors: `X-Client-Type: ANDROID`, `Authorization`, `X-Request-Id`; `Authenticator` performs single-flight refresh on 401 and retries once.
- Tokens: DataStore + Tink AEAD with Android Keystore master key.
- Base URLs from `BuildConfig` (`API_URL`, `REALTIME_URL`, `WEB_APP_URL`) per build type (`debug` → `http://10.0.2.2:4000`).

## 5. Enforcement Runtime (P1, behind `FEATURE_ENFORCEMENT`)

```text
FCM data msg / socket enforcement:state / WorkManager 15-min sync
        └─▶ EnforcementRepository.sync() → GET /enforcement/state → persist (DataStore)
                 └─▶ StateFlow<EnforcementState> observed by:
                       • FokuslahAccessibilityService → block foreground packages not allowed
                       • FokuslahNotificationListener → request timed OS snooze per notification policy
                       • status UI and optional widget/tile → observe only
                 └─▶ ack via socket (or REST fallback POST /enforcement/ack when socket down)
```

- Allowed-set resolution (`domain/enforcement/AllowedApps.kt`) = shared BR-ENF-05/06 logic + runtime-resolved defaults: `RoleManager` default dialer/SMS/home, `Settings.Secure.DEFAULT_INPUT_METHOD`, own package.
- Launchable app list via `PackageManager.queryIntentActivities(MAIN/LAUNCHER)` with manifest `<queries>`; **no** `QUERY_ALL_PACKAGES`.
- Intercepts stored in Room and flushed by WorkManager (`POST /enforcement/intercepts`).

The server resolves the owner's category-linked or default profile into the Android part of a versioned `EnforcementState`. Consume its app-access and notification exceptions independently; add mandatory device-specific exceptions locally. Profile edits recompute policy for an active session. Never send the installed-app inventory. Offline, apply only a valid lease; after expiry stop blocking and stop requesting snoozes.

The notification listener considers only the package, category and transient OS key needed to pass through or snooze the original. With management enabled, only a valid focus lock can hold notifications (BR-ENF-11); daily lock alone does not. Exempt system-critical apps, CALL, ALARM and independently allowed notifications; do not override Android sound/channel/DND. When authority ends, stop issuing or renewing snoozes and let Android return the originals. Do not inspect content, persist keys, cancel, recreate, replay or produce a count summary. The measured/disclosed redelivery bound is a release gate, not a promise of immediate unsnooze or pre-alert silence.

Usage Access and pickup each need **separate documented PRV-05 clearance** before real inputs. If cleared, request usage access separately; aggregate OS day buckets in memory for the manual picker and chart, then discard. On denial/revocation, keep manual configuration, clear derived results and show charts as unavailable. No per-app history, analytics, backups or network path. Pickup does not require Usage Access: evaluate a physical lift and upright/unlocked evidence with the local foreground exemption, and become unavailable if evidence or authority is missing. Only the bound desktop host can confirm a violation (see [monitoring](./monitoring.md#optional-android-pickup-input-p2-not-the-camera-or-presence-input)).

An installed widget observes goal, active deadline and lock state, not a periodic timer job. The optional `TileService` requests a status refresh when tapped; neither surface controls locks, sends heartbeats or arms sensors. When absent, signed out, missing a goal, offline or expired, clear personal state or show unavailable/last-known state as appropriate.

## 5a. Camera Companion Runtime (P1)

```text
companion:offer (socket) / FCM data message
        └─▶ CompanionOfferSheet or heads-up notification ("Use this phone as hand detection")
              └─▶ POST /companion-offers/:id/accept → companion token
                    └─▶ CameraCompanionService (foreground, type camera)
                          ├─ CameraX ImageAnalysis → MediaPipe Hand Landmarker / Object Detector (camera/)
                          ├─ monitoring/hand/ → hand state, calibration, session check
                          └─ companion socket (companion token) → companion:signal, companion:calibration
                                                              ← companion:hand-profile, companion:check-reset, companion:bound
```

- The companion socket is separate from the device's own authenticated socket; it ends when the user taps Stop, the bound session ends or the token is revoked (FR-AND-12).
- Nothing from the camera pipeline is persisted or logged; only state messages and calibration numbers leave the process.

## 6. Manifest Essentials

Permissions: `INTERNET`, `POST_NOTIFICATIONS`, `CAMERA` (camera companion, lockdown QR), `FOREGROUND_SERVICE` + `FOREGROUND_SERVICE_CAMERA` (camera companion) and other types (P5), `RECEIVE_BOOT_COMPLETED` (resync after reboot), `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` (explained, optional). Services: accessibility (`BIND_ACCESSIBILITY_SERVICE`, config limited to `typeWindowStateChanged`), notification listener (`BIND_NOTIFICATION_LISTENER_SERVICE`), FCM. Deep links: `fokuslah://lockdown`; verified `https://<WEB_APP_HOST>/…/companion` is **not** handled by the app.

The optional usage grant is separate special access, not a prerequisite to pairing, app blocking, pickup or status. Do not add a P2 sensor foreground-service type or request background-start privileges from this document. Validate any visible session-limited design under the proposed runtime ADR; no compulsory battery exemption or new external origin.

## 7. Testing

The [testing standard](../standards/testing.md) separates emulator contract tests from physical stock/OEM and privacy release evidence.

- JVM: domain logic (shared JSON vectors loaded from `packages/shared/src/domain/__fixtures__/` via Gradle test resources), repositories with `MockWebServer`, ViewModels with Turbine.
- JVM: hand engine (`monitoring/hand/`) with the prototype's ported cases and a constants check (FR-AND-11) against `packages/shared/src/constants/limits.generated.json`. `pnpm generate` writes that file from `limits.ts`; it is committed, never hand-edited, covered by the CI codegen drift check, and added to the Gradle test resources like the shared domain vectors.
- AndroidTest: BlockActivity, accessibility event handling (instrumented with `UiAutomator`), Compose UI tests for the Companion Offer prompt, calibration wizard and allowlist.
- Manual (physical devices): camera companion fps, temperature and battery over a 50-minute run (AC-AND-10).
- Commands: `./gradlew :app:testDebugUnitTest`, `./gradlew :app:connectedDebugAndroidTest`, `./gradlew :app:lint`.
