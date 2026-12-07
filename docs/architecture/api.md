# API Architecture

> **Authority:** HTTP API structure, conventions, error model, and the OpenAPI/SDK generation pipeline. Coding rules for NestJS live in [standards/backend.md](../standards/backend.md); OpenAPI authoring rules in [standards/openapi.md](../standards/openapi.md). Realtime is in [realtime.md](./realtime.md).

## 1. Basics

| Item               | Value                                                                                                                                       |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Framework          | NestJS 11, Express platform (`@nestjs/platform-express`)                                                                                    |
| Base path          | `/api/v1` (global prefix)                                                                                                                   |
| Swagger UI         | `/api/docs` (disabled when `NODE_ENV=production` unless `SWAGGER_ENABLED=true`)                                                             |
| OpenAPI JSON       | `/api/docs-json` (same condition); committed copy at `packages/contracts/openapi.json`                                                      |
| Health             | `GET /api/v1/health` (liveness), `GET /api/v1/health/ready` (DB + Redis)                                                                    |
| Content type       | `application/json; charset=utf-8` (except uploads: `multipart/form-data`, downloads: file streams)                                          |
| Auth header        | `Authorization: Bearer <accessToken>`                                                                                                       |
| Client type header | `X-Client-Type: WEB \| EXTENSION \| ANDROID \| CAMERA_COMPANION` (absent → `WEB`; any other value → `400 VALIDATION_FAILED`)                |
| Request id         | `X-Request-Id` accepted or generated; echoed in responses and logs                                                                          |
| Versioning         | URI major version (`v1`). Breaking changes require a new major path or explicit approval (AGENTS.md). Additive changes are allowed in `v1`. |

CR-0046 keeps the Web and Extension token sign-in transport on POST /auth/login. The authenticated GET /auth/extension-login-token only returns configured status. POST issues or explicitly replaces the credential after recent Web proof. POST /auth/register and the email-link sign-in endpoints are deprecated, returning 404 FEATURE_DISABLED.

## 2. Application Layout (`apps/api/src`)

```text
src/
├── main.ts                     # bootstrap(): create app, global prefix, Swagger, start listening
├── app.module.ts               # imports infrastructure + all feature modules
├── openapi.ts                  # builds the OpenAPI document without listening (used by codegen)
├── config/                     # env.ts (Zod-validated env), typed config providers
├── common/
│   ├── auth/                   # guards (JwtAuthGuard, RolesGuard, AccountStatusGuard), decorators
│   │                           # (@CurrentUser, @Public, @Roles, @AllowUnverified, @AllowPendingDeletion, @ClientTypes)
│   ├── errors/                 # AppException, error-code → HTTP status map, global exception filter
│   ├── interceptors/           # logging context, lastActiveAt
│   ├── pipes/                  # (nestjs-zod ZodValidationPipe registered globally)
│   ├── clock/                  # Clock provider (injectable now()) — never call Date.now() in services
│   └── pagination/             # helpers to build paginated responses
├── infrastructure/
│   ├── database/               # Drizzle provider (DB token), transaction helper
│   ├── redis/                  # ioredis provider (lazyConnect)
│   ├── queue/                  # BullMQ root config, queue names
│   ├── realtime/               # Socket.IO gateway, Redis adapter, RealtimeEmitter service
│   ├── storage/                # StorageService (encrypted files)
│   ├── mail/                   # Mailer (Nodemailer)
│   ├── push/                   # WebPushSender, FcmSender
│   └── ai/                     # AiProvider abstraction (AI SDK), mock provider
└── modules/<domain-key>/       # one folder per domain key (see docs/features/README.md)
    ├── <key>.module.ts
    ├── <key>.controller.ts     # HTTP only
    ├── <key>.service.ts        # business logic
    ├── <key>.repository.ts     # Drizzle queries (or repository/ folder when several)
    ├── dto/                    # createZodDto classes wrapping @fokuslah/schemas
    ├── jobs/                   # BullMQ processors owned by this module (if any)
    ├── events/                 # realtime emit helpers for this domain (if any)
    └── tests/                  # *.test.ts unit tests
apps/api/tests/                 # *.e2e.ts API end-to-end tests (Supertest + real Postgres/Redis)
```

## 3. Resource & Naming Conventions

- Paths: plural kebab-case nouns, nested at most one level (`/focus-sessions/:id/distractions`). Commands on a resource are `POST /<resource>/:id/<verb>` (e.g. `/pause`).
- JSON fields: camelCase. Query params: camelCase. Enum values: UPPER_SNAKE.
- IDs: UUID strings. Dates: `YYYY-MM-DD` for local dates; ISO 8601 UTC with `Z` for instants.
- Status codes: `200` read/update, `201` create, `202` accepted async, `204` no content.
- Partial updates use `PATCH` with partial schemas; full replacement of collections uses `PUT`.

## 4. Responses & Errors

### 4.1 Success

**No envelope.** The body is the resource (or `204`). This keeps generated SDK types direct.

### 4.2 Pagination

Query: `page` (≥ 1, default 1), `limit` (1–100, default 20). Response:

```json
{ "items": [ ... ], "page": { "page": 1, "limit": 20, "total": 134, "totalPages": 7 } }
```

Built with `paginated(ItemSchema)` from `@fokuslah/schemas/common`.

### 4.3 Error body (all non-2xx)

```json
{
  "error": {
    "code": "SESSION_ALREADY_ACTIVE",
    "message": "A focus session is already active.",
    "details": { "sessionId": "…" },
    "requestId": "01J…"
  }
}
```

- `code`: from the catalog `packages/shared/src/constants/error-codes.ts` (`ERROR_CODES` object with `{ status, defaultMessage }`). Clients translate by `code`; `message` is English, for logs/developers.
- `details`: optional, schema per code; for `VALIDATION_FAILED` it is `{ issues: [{ path: string[], code, message }] }` from Zod.
- Services throw `AppException(code, details?)`; the global filter maps unknown errors to `500 INTERNAL_ERROR` without leaking internals.

### 4.4 Generic error codes

| Code                                                 | HTTP |
| ---------------------------------------------------- | ---- |
| `VALIDATION_FAILED`                                  | 400  |
| `UNAUTHENTICATED`                                    | 401  |
| `FORBIDDEN`                                          | 403  |
| `NOT_FOUND` (route) / `<ENTITY>_NOT_FOUND`           | 404  |
| `CONFLICT` / domain conflicts                        | 409  |
| `GONE` / token & code invalid                        | 410  |
| `PAYLOAD_TOO_LARGE`                                  | 413  |
| `UNPROCESSABLE` / consent & calibration requirements | 422  |
| `RATE_LIMITED`, `AI_QUOTA_EXCEEDED`                  | 429  |
| `INTERNAL_ERROR`                                     | 500  |
| `AI_PROVIDER_UNAVAILABLE`                            | 502  |
| `FEATURE_DISABLED`                                   | 404  |

Domain codes are listed in each feature spec's API table; every code used in code MUST exist in the catalog (unit test asserts catalog completeness vs. thrown codes via a typed union).

## 5. Validation & Serialization

- Requests: global `ZodValidationPipe` (nestjs-zod). Every `@Body()`, `@Query()`, `@Param()` uses a DTO created with `createZodDto(Schema)` where `Schema` is imported from `@fokuslah/schemas`. Route params that are UUIDs use `IdParamDto`.
- Responses: global `ZodSerializerInterceptor`; every handler declares `@ZodSerializerDto(ResponseDto)` (or `@ZodResponse` helper) so extra fields (e.g. `passwordHash`) are stripped and the OpenAPI response schema is emitted.
- Dates: Drizzle returns `Date`; response schemas use `z.iso.datetime()` with a codec/transform that serializes `Date` → ISO string. Helper `isoDateTime()` exported from `@fokuslah/schemas/common`.

## 6. Cross-Cutting Middleware Order

`helmet` → CORS (origins from `CORS_ORIGINS`) → cookie-parser → request id + pino HTTP logger → `JwtAuthGuard` (global; `@Public()` opts out) → throttler guard (Redis store, so user-keyed trackers see the JWT; CR-0021: authenticated GET/HEAD/OPTIONS are skipped, authenticated writes get the doubled budget, refresh resolves its limit by session liveness) → `AccountStatusGuard` (global) → `RolesGuard` → validation pipe → handler → serializer interceptor → exception filter.

## 7. Background Jobs

BullMQ queues (names in `apps/api/src/infrastructure/queue/queue-names.ts`): `email`, `push`, `ai`, `scheduling`, `maintenance`, `stats`. Repeatable schedulers registered at startup (idempotent ids):

| Job                      | Queue       | Schedule                                                                                                 | Spec                               |
| ------------------------ | ----------- | -------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| `session-watchdog`       | maintenance | every 30 s                                                                                               | BR-SES-14…16                       |
| `retention-purge`        | maintenance | daily 03:30 UTC                                                                                          | BR-DATA-02                         |
| `account-purge`          | maintenance | hourly                                                                                                   | user-lifecycle §3                  |
| `unverified-purge`       | maintenance | daily                                                                                                    | UL-03                              |
| `enforcement-refresh`    | maintenance | every 5 min                                                                                              | BR-ENF-09 (browser and Android P1) |
| `companion-offer-expiry` | maintenance | every 1 min                                                                                              | BR-PAIR-06, FR-DEV-09              |
| `local-midnight`         | maintenance | every 15 min (processes users whose local midnight passed)                                               | BR-ENF-02, BR-SOC-05               |
| `calendar-schedule`      | scheduling  | on demand, debounced 60 s per user (job id `calendar-schedule:{userId}`)                                 | BR-CAL-06/07                       |
| `flexible-next-week`     | scheduling  | every 15 min (users at 00:30 local)                                                                      | BR-CAL-07                          |
| `task-blocks-missed`     | maintenance | every 15 min                                                                                             | BR-CAL-08                          |
| `block-reminders`        | push        | every 1 min                                                                                              | calendar FR-CAL-07                 |
| `rebalance`              | scheduling  | on demand, debounced 60 s per user (job id `rebalance:{userId}`) + every 15 min for users at 03:00 local | BR-PLN-09/10 (P3)                  |
| `deadline-reminders`     | maintenance | every 15 min (users at 09:00 local)                                                                      | P3                                 |
| `streak-at-risk`         | maintenance | every 15 min (users at 20:00 local)                                                                      | P4                                 |
| `leaderboards`           | stats       | every 10 min                                                                                             | BR-SOC-03 (P4)                     |
| `room-cleanup`           | maintenance | every 1 min                                                                                              | BR-SOC-08 (P4)                     |

Jobs are idempotent and use the injected `Clock`. Workers run in the API process (`WORKERS_ENABLED=true`, default) and can be disabled per instance.

In P3, `DOCUMENT_EXTRACTION` accepts document/object references only. Reuse the extraction job for native text and local OCR; never queue a source file, rendered page, extracted text or external OCR request. If still pending at the analysis wait limit, expose processing/retry without invoking the model. Partial or failed extraction must be visible and explicitly omitted or corrected before proceeding. Stage membership, order, target and imported busy-time changes feed the existing per-user debounced scheduling jobs; stage markers create no new reminder job.

## 8. File Uploads

`multipart/form-data` via `@nestjs/platform-express` (Multer) with **memory storage only**; per-route size limits (`screen-checks` 400 KB, documents 10 MB). For screen checks only, `tabContext` is an optional bounded request-only field: enforce BR-SCR-13/14 before prompt assembly. Omit unverified context; reject malformed fields without echoing values. Never store context or include it in result/history, job payloads or diagnostics. Content type is sniffed (`file-type` package) — never trust the extension or client MIME.

P3 timetable routes (`POST /calendar-imports/preview`, `POST /calendar-imports/commit`) require authentication, ownership and `FEATURE_AI_PLANNING`. Bound the file, term and expansion by BR-CAL-10/11; validate iCalendar content, not just its declared MIME. The preview is a dry run with no database, queue or realtime side effects. Commit must freshly validate the owner-bound preview and selected rows against current inputs in one transaction; a stale preview needs a new review, not silent edits. Notify only after a nonempty commit. Never persist the feed, fetch a referenced resource or send input to the AI provider.

Planner document routes may receive sniffed PNG/JPEG and scanned PDFs as well as the existing formats. Only first-party upload, storage, native extraction/OCR and owner-authorized download paths handle original media; no external OCR service or planning-model provider receives it. Scope stage-task CRUD, reordering and subtask assignment by owner **and** project; keep DTOs schema-first and generated clients compatible with flat projects (see [planner](../features/planner.md)).

CR-0035: the Web-only, authenticated avatar upload accepts one exact-size RGBA part. The API validates the pixel count and encodes a canonical PNG before encrypted, owner-scoped storage. It never accepts image URLs or stores source files or metadata.

## 9. OpenAPI & SDK Generation Pipeline

| Step                  | Command (root)                                                                                            | Output                                                                                    |
| --------------------- | --------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Build API document    | `pnpm generate:openapi` builds the API and workspace dependencies, then runs its offline `openapi` script | `packages/contracts/openapi.json` (sorted keys)                                           |
| Generate TS SDK types | `pnpm generate:sdk` reads the local contract with `openapi-typescript`                                    | `packages/sdk/typescript/src/generated/schema.d.ts` (committed)                           |
| Kotlin SDK            | Gradle `openApiGenerate` task in `packages/sdk/kotlin` (runs automatically before `compileKotlin`)        | `packages/sdk/kotlin/build/generated/` (not committed)                                    |
| Contract + TS types   | `pnpm generate`                                                                                           | Runs the first two steps; the Kotlin SDK generates at Gradle build time.                  |
| Android icons         | `pnpm generate:icons`                                                                                     | Committed VectorDrawables from the local registry (ADR 0019).                             |
| Drift check           | `pnpm generate:check`                                                                                     | Regenerates contract, TS types and icons; fails on changed, missing or untracked outputs. |

`openapi.ts` must build the document **without connecting** to Postgres or Redis (providers connect lazily; `OPENAPI_GENERATE=1` disables workers and gateway listeners).

Realtime payload schemas are injected into `components.schemas` of the document with the vendor extension `x-fokuslah-realtime: "<event-name>"` so the Kotlin generator emits models for them (see [realtime.md](./realtime.md) §6).

**SCREEN mode authority (M4-04):** At start validate additive mode-specific consent, host ownership and readiness; store the accepted mode, defaulting legacy SCREEN to bound. For upload and resume use that authoritative mode, never a per-request override. Reject stale host/generation evidence; no browser-only enrichment. No new job or provider route.
