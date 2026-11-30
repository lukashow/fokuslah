---
name: fokuslah-api-change
description: Use when adding or changing a Fokuslah! REST endpoint, request/response schema, error code, or realtime event — schema-first workflow through NestJS, OpenAPI generation, SDK regeneration, consumer updates, and tests.
---

# Add or change an API contract

Authority: `docs/architecture/api.md`, `docs/standards/backend.md` §6, `docs/standards/openapi.md`, `docs/architecture/realtime.md`.

## 0. Classify

- Additive (new endpoint/optional field/new response field) → proceed.
- Breaking (remove/rename endpoint, field, `operationId`, enum value; required-ness or type change; error semantics) → **stop and ask** (AGENTS.md §8.2); if approved, all consumers change in the same WP.
- Endpoint not in the feature spec's API table → spec gap: use `fokuslah-requirement-change` first.

## 1. Commit sequence (one commit each, via `fokuslah-commit`)

1. `feat(shared)`: new error codes in `packages/shared/src/constants/error-codes.ts` (code → HTTP status, default message) and constants in `limits.ts` (+ `feature-rules.md` §13 if new).
2. `feat(schemas)`: Zod schemas in `packages/schemas/src/<domain-key>/` named per `standards/naming.md` §3, with `.meta({ id })`, `.describe()` on non-obvious fields, `isoDateTime()` for instants; export from the package index. Unit-test refinements.
3. `feat(db)` (if needed): via `fokuslah-db-migration`.
4. `feat(api)`: repository method + unit test (owner-scoped query).
5. `feat(api)`: service method + unit test (rules, `AppException` codes, injected `Clock`, domain events after commit).
6. `feat(api)`: DTOs (`createZodDto`) + controller handler with `@ApiOperation({ summary, operationId: '<domainKeyCamel>_<action>' })`, `@ZodSerializerDto`, `@ApiErrors(...)`, guards/decorators; e2e test in `apps/api/tests/<domain-key>.e2e.ts` covering success, 400, 401, cross-user 404, each domain error, and the spec's ACs.
7. Realtime (if any): payload schema in `packages/schemas/src/realtime/`, register in `packages/contracts/src/realtime/events.ts`, emit via `RealtimeEmitter` after commit, server-side validation test; add the row in `architecture/realtime.md` §5.
8. `chore(contracts,sdk)`: `pnpm generate`; inspect `git diff packages/contracts/openapi.json` (only intended changes); commit generated files alone.
9. Consumers: web hooks (`apps/web/features/<key>/api/`), extension, Android repositories as applicable — separate commits per workspace.

## 2. Verify

`pnpm --filter @fokuslah/api test`, `pnpm test:e2e:api`, `pnpm typecheck` (all consumers), `pnpm generate && git diff --exit-code packages/contracts packages/sdk/typescript/src/generated`, Android `./gradlew :app:compileDebugKotlin` when the Android app exists.
