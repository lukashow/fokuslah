# Android Architecture

> **Authority:** Structure of `apps/android` and the Kotlin SDK integration. Decision: [ADR 0013](../adr/0013-android-stack.md). Features: [android-app.md](../features/android-app.md), [enforcement.md](../features/enforcement.md).

## 1. Stack

Kotlin 2.x, Jetpack Compose (Material 3), MVVM with `ViewModel` + `StateFlow`, Hilt (DI), Coroutines/Flow, generated Kotlin SDK (Retrofit 2 + OkHttp + kotlinx.serialization), Room (P5 cache, P2 intercept queue), DataStore (preferences + encrypted tokens via Tink AEAD), WorkManager (periodic sync, hydration in P5), Firebase Cloud Messaging, Socket.IO Java client, CameraX + ML Kit Barcode Scanning (QR), Media3 ExoPlayer (P5 music), Vico (P5 charts), MediaPipe Tasks Vision Android (P5 optional monitoring), LiveKit Android SDK (P5 rooms). All versions in `gradle/libs.versions.toml`.

Icons: Tabler icons as generated VectorDrawables `res/drawable/ic_tabler_<name>.xml` produced by `pnpm generate:icons` from the shared registry (`packages/ui/src/icons/registry.ts`) and the local `@iconify-json/tabler` set ([ADR 0019](../adr/0019-offline-icons-and-assets.md)). Do not hand-edit them and do not add Compose icon libraries or `material-icons-extended`.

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
        │   │   │   └── usecase/
        │   │   ├── service/
        │   │   │   ├── FokuslahAccessibilityService.kt
        │   │   │   ├── FokuslahNotificationListener.kt
        │   │   │   ├── FokuslahMessagingService.kt     # FCM
        │   │   │   └── FocusTimerService.kt            # P5 foreground service
        │   │   └── ui/
        │   │       ├── theme/
        │   │       ├── navigation/
        │   │       ├── auth/, pairing/, permissions/, allowlist/, status/, block/, settings/   # P2
        │   │       └── <domainkey>/ …                                                         # P5
        │   └── res/ (values, values-ms, values-zh-rCN, xml/accessibility_service_config.xml)
        ├── test/java/…            # JVM unit tests
        └── androidTest/java/…     # instrumented tests (AndroidTest)
```

The scaffold folders `apps/android/{data,domain,ui,di,tests}` at the app root are moved into `app/src/main/java/...` and `app/src/test|androidTest`.

## 3. Kotlin SDK (`packages/sdk/kotlin`)

- Standalone Gradle build (JVM library) applying `org.openapi.generator`: `generatorName = "kotlin"`, `library = "jvm-retrofit2"`, `serializationLibrary = "kotlinx_serialization"`, `useCoroutines = true`, `enumUnknownDefaultCase = true`, packages `com.stuckqueuevalley.fokuslah.sdk.{api,model,infrastructure}`, input `../../contracts/openapi.json`, output `build/generated/openapi`.
- Generated sources are added to the main source set; nothing generated is committed. A thin hand-written `FokuslahSdk.kt` (outside generated dirs) exposes a factory taking `OkHttpClient` and base URL.
- Android consumes it via composite build (`includeBuild`) and `implementation("com.stuckqueuevalley.fokuslah:sdk")`.

## 4. Networking & Auth

- OkHttp interceptors: `X-Client-Type: ANDROID`, `Authorization`, `X-Request-Id`; `Authenticator` performs single-flight refresh on 401 and retries once.
- Tokens: DataStore + Tink AEAD with Android Keystore master key.
- Base URLs from `BuildConfig` (`API_URL`, `REALTIME_URL`, `WEB_APP_URL`) per build type (`debug` → `http://10.0.2.2:4000`).

## 5. Enforcement Runtime (P2)

```text
FCM data msg / socket enforcement:state / WorkManager 15-min sync
        └─▶ EnforcementRepository.sync() → GET /enforcement/state → persist (DataStore)
                 └─▶ StateFlow<EnforcementState> observed by:
                       • FokuslahAccessibilityService → block foreground packages not allowed
                       • FokuslahNotificationListener → cancel notifications under focus lock
                       • status UI
                 └─▶ ack via socket (or REST fallback POST /enforcement/ack when socket down)
```

- Allowed-set resolution (`domain/enforcement/AllowedApps.kt`) = shared BR-ENF-05/06 logic + runtime-resolved defaults: `RoleManager` default dialer/SMS/home, `Settings.Secure.DEFAULT_INPUT_METHOD`, own package.
- Launchable app list via `PackageManager.queryIntentActivities(MAIN/LAUNCHER)` with manifest `<queries>`; **no** `QUERY_ALL_PACKAGES`.
- Intercepts stored in Room and flushed by WorkManager (`POST /enforcement/intercepts`).

## 6. Manifest Essentials

Permissions: `INTERNET`, `POST_NOTIFICATIONS`, `CAMERA` (QR, P5 monitoring), `FOREGROUND_SERVICE` + type-specific (P5), `RECEIVE_BOOT_COMPLETED` (resync after reboot), `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` (explained, optional). Services: accessibility (`BIND_ACCESSIBILITY_SERVICE`, config limited to `typeWindowStateChanged`), notification listener (`BIND_NOTIFICATION_LISTENER_SERVICE`), FCM. Deep links: `fokuslah://pair`, `fokuslah://lockdown`, and verified `https://<WEB_APP_HOST>/…/companion` is **not** handled by the app.

## 7. Testing

- JVM: domain logic (shared JSON vectors loaded from `packages/shared/src/domain/__fixtures__/` via Gradle test resources), repositories with `MockWebServer`, ViewModels with Turbine.
- AndroidTest: BlockActivity, accessibility event handling (instrumented with `UiAutomator`), Compose UI tests for pairing and allowlist.
- Commands: `./gradlew :app:testDebugUnitTest`, `./gradlew :app:connectedDebugAndroidTest`, `./gradlew :app:lint`.
