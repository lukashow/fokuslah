# Kotlin SDK

From the workspace root, run `pnpm generate` to refresh the contract. With a JDK 17 or newer, run:

```sh
./apps/android/gradlew -p packages/sdk/kotlin build
```

On Windows, use `apps\android\gradlew.bat`. The standalone JVM build does not need an installed Android SDK or running backend. Compilation runs OpenAPI Generator first; generated Kotlin stays under `build/generated/openapi/` and must not be edited or committed.

Android resolves `com.stuckqueuevalley.fokuslah:sdk` through its Gradle composite build. Pass the configured Fokuslah **origin** (not the `/api/v1` path) and the application-owned OkHttp client to `FokuslahSdk.create(origin, client)`; create services using the generated interfaces, e.g. `.create(HealthApi::class.java)`. The factory does not install body logging or follow redirects.
