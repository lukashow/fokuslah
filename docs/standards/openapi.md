# OpenAPI & SDK Standards

> Decisions: [ADR 0002](../adr/0002-openapi-first.md), [ADR 0007](../adr/0007-nestjs-zod-openapi.md), [ADR 0008](../adr/0008-sdk-generation.md). Pipeline: [architecture/api.md §9](../architecture/api.md#9-openapi--sdk-generation-pipeline).

## 1. Source of Truth

- The OpenAPI document is **generated** from NestJS controllers + `nestjs-zod` DTOs. It is never edited by hand.
- Request/response shapes are defined **once** as Zod schemas in `@fokuslah/schemas`. DTO classes wrap them with `createZodDto`.
- `packages/contracts/openapi.json` and `packages/sdk/typescript/src/generated/schema.d.ts` are committed generated artifacts. Kotlin SDK sources are generated at build time.

## 2. Authoring Rules

| Rule                   | Detail                                                                                                                                                                        |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Every route documented | `@ApiTags('<Domain Title>')` on controller; `@ApiOperation({ summary, operationId })` on handler                                                                              |
| `operationId`          | `<domainKeyCamel>_<action>`, unique, stable (renaming is a breaking change for the Kotlin SDK)                                                                                |
| Responses              | `@ZodSerializerDto(Dto)` for 2xx bodies; `@HttpCode(204)` for empty; `@ApiErrors(...codes)` for error responses — all errors reference the shared `ErrorResponse` component   |
| Auth                   | `@ApiBearerAuth()` applied globally via `DocumentBuilder`; public routes marked with `@Public()` also get `security: []` via the helper                                       |
| Schema names           | Zod schemas registered with `.meta({ id: '<Name>' })` (Zod 4) so components get stable names equal to the schema name without the `Schema` suffix (`Task`, `CreateTaskInput`) |
| Descriptions           | `.describe()` on non-obvious fields (units: seconds vs minutes, local date vs instant)                                                                                        |
| Enums                  | Zod enums built from shared tuples → emitted as string enums                                                                                                                  |
| Dates                  | `isoDateTime()` → `type: string, format: date-time`; local dates → `format: date`                                                                                             |
| Pagination             | `paginated(ItemSchema)` helper → component `<Item>Page`                                                                                                                       |
| Uploads                | `@ApiConsumes('multipart/form-data')` + `@ApiBody` with the multipart schema helper                                                                                           |
| Realtime               | Payload schemas injected as `Realtime<EventName>` components (architecture/realtime.md §6)                                                                                    |
| Post-processing        | `cleanupOpenApiDoc()` from nestjs-zod, then keys sorted for deterministic diffs                                                                                               |

## 3. Change Management

| Change                                                                                                                                     | Classification | Rule                                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------------ | -------------- | --------------------------------------------------------------------------------------------- |
| Add endpoint, add optional request field, add response field, add enum value consumed only by our clients                                  | Non-breaking   | Allowed                                                                                       |
| Remove/rename endpoint, field, `operationId`, or enum value; make optional field required; change type/format; change error code semantics | **Breaking**   | Requires explicit approval; update all consumers (web, extension, Android) in the same change |

Before finishing any API change: run `pnpm generate`, inspect the diff of `openapi.json`, run typecheck for web and extension, and build the Kotlin SDK + Android (`./gradlew :app:compileDebugKotlin`) when available.

## 4. TypeScript SDK (`@fokuslah/sdk`)

```text
packages/sdk/typescript/src/
├── generated/schema.d.ts      # openapi-typescript output (do not edit)
├── client.ts                  # createApiClient(): openapi-fetch client + auth/refresh middleware
├── errors.ts                  # ApiError type (from ErrorResponse component), isApiError(), error-code helpers
└── index.ts
```

- Consumers import only from `@fokuslah/sdk` (`createApiClient`, `type paths`, `type components`, `ApiError`).
- Types for app code come from `@fokuslah/schemas` (`z.infer`) or SDK `components['schemas']['Task']` — both describe the same shape; prefer `@fokuslah/schemas` types in UI code and SDK types only at the API boundary.
- Never hand-write fetch wrappers or response interfaces for API endpoints.

## 5. Kotlin SDK

Generated per architecture/android.md §3. Hand-written Kotlin DTOs for API payloads are forbidden; mapping to UI/domain models happens in repositories.

## 6. Verification Commands

```bash
pnpm generate                      # openapi.json + TS SDK
git diff --stat packages/contracts packages/sdk/typescript/src/generated
pnpm typecheck
(cd apps/android && ./gradlew :app:compileDebugKotlin)   # when Android toolchain is available
```
