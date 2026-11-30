# ADR 0008: SDK Generation Tooling and Role of packages/contracts

## Context

ADR 0002 requires generated TypeScript and Kotlin SDKs but does not choose tools. The scaffold contains hand-written client interfaces in `packages/contracts` and a hand-written client in `packages/sdk/typescript`, which duplicate the API.

## Decision

- **TypeScript:** `openapi-typescript` generates types from `packages/contracts/openapi.json` into `packages/sdk/typescript/src/generated/schema.d.ts`; the runtime client is `openapi-fetch` wrapped by `createApiClient()` with auth/refresh middleware. Generated types are committed.
- **Kotlin:** OpenAPI Generator (Gradle plugin, `kotlin` generator, `jvm-retrofit2` + `kotlinx_serialization`, coroutines) generates the SDK at build time in `packages/sdk/kotlin`; generated sources are not committed.
- **packages/contracts** holds the generated `openapi.json` and the realtime event catalog (event name → Zod schema, typed Socket.IO interfaces). Hand-written HTTP interfaces are removed.

## Consequences

- Clients never hand-write HTTP types; CI checks for generation drift.
- Kotlin builds require a JDK (already required for Android).
- Realtime payload schemas are injected into the OpenAPI document so Kotlin models are generated for them too.

## Alternatives Considered

- **Orval:** Generates TanStack Query hooks but produces large generated code and more configuration; rejected for simplicity.
- **OpenAPI Generator for TypeScript:** Heavier output and a Java dependency for the TS toolchain.
