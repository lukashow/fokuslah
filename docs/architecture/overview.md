# Architecture Overview

> **Authority:** System-level structure, component responsibilities, dependency directions, and the main runtime flows. Detailed per-area documents are linked in §8. Decisions are recorded as ADRs in `docs/adr/`.

## 1. System Context

```text
                      ┌──────────────────────────── User devices ─────────────────────────────┐
                      │                                                                        │
  ┌──────────────┐    │  ┌──────────────────────┐   ┌──────────────────┐   ┌────────────────┐ │
  │ AI provider  │    │  │ Web app / PWA        │   │ Browser extension│   │ Android app    │ │
  │ (via AI SDK) │    │  │ Next.js (host:       │   │ WXT (Chrome,     │   │ Kotlin/Compose │ │
  └──────▲───────┘    │  │ timer, MediaPipe,    │   │ Firefox) web     │   │ hand camera,   │ │
         │            │  │ screen capture)      │   │ blocking, tab    │   │ app/notif lock │ │
         │            │  └─────────┬────────────┘   │ signals          │   │ (P5) full app  │ │
         │            │            │  ┌───────────┐ └────────┬─────────┘   └───────┬────────┘ │
         │            │            │  │ Phone     │          │                     │          │
         │            │            │  │ companion │          │                     │          │
         │            │            │  │ (backup)  │          │                     │          │
         │            └────────────┼──┴─────┬─────┴──────────┼─────────────────────┼──────────┘
         │                         │ HTTPS REST + Socket.IO  │                     │   ▲ FCM
         │                ┌────────▼─────────────────────────▼─────────────────────▼─┐ │
         │                │ Caddy (TLS, routing: /api/* /socket.io/* → api; / → web)  │ │
         │                └────────┬───────────────────────────────┬─────────────────┘ │
         │                ┌────────▼─────────┐            ┌────────▼─────────┐         │
         └────────────────│ API (NestJS)     │◀──────────▶│ Web server       │         │
                          │ REST, Socket.IO, │            │ (Next.js SSR)    │         │
                          │ BullMQ workers   │────────────┼──────────────────┼─────────┘
                          └──┬─────┬──────┬──┘            └──────────────────┘
                             │     │      │
                 ┌───────────▼┐ ┌──▼────┐ ┌▼──────────────────┐  ┌────────────┐  ┌───────────┐
                 │ PostgreSQL │ │ Redis │ │ fokuslah-data/    │  │ SMTP       │  │ LiveKit   │
                 │ (Drizzle)  │ │       │ │ encrypted files   │  │ (Mailpit   │  │ (P4, SFU) │
                 └────────────┘ └───────┘ └───────────────────┘  │ in dev)    │  └───────────┘
                                                                 └────────────┘
```

## 2. Components

| Component             | Location                  | Responsibility                                                                                                                                                        | Must not                                                                           |
| --------------------- | ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Web app               | `apps/web`                | UI for all features; **session host** (timer display, MediaPipe monitoring, screen capture, violation engine); PWA + service worker                                   | Hold business rules other than the shared pure functions; persist monitoring media |
| API                   | `apps/api`                | All business logic and authorization; REST + Socket.IO gateway; background jobs (BullMQ workers in the same process); AI orchestration; file storage                  | Trust client-computed metrics or state                                             |
| Extension             | `apps/extension`          | Website blocking (DNR), active-tab domain signals, popup status                                                                                                       | Hold business rules beyond applying `EnforcementState`                             |
| Android               | `apps/android`            | P1: camera companion for hand detection (ADR 0022), registration, app/notification enforcement (behind `FEATURE_ENFORCEMENT`); P5: full client                        | Duplicate API DTOs by hand                                                         |
| `@fokuslah/shared`    | `packages/shared`         | Constants, `as const` enums, error codes, limits, **pure domain functions** (productivity, session machine, enforcement state, streaks, time/period math), validators | Import from any other workspace package or any framework                           |
| `@fokuslah/schemas`   | `packages/schemas`        | Zod schemas for every API request/response, realtime payload, and JSON column                                                                                         | Contain business logic beyond validation                                           |
| `@fokuslah/db`        | `packages/db`             | Drizzle schema, migrations, seeds, DB client factory                                                                                                                  | Import from apps or `schemas`                                                      |
| `@fokuslah/contracts` | `packages/contracts`      | Generated `openapi.json`; realtime event catalog (event name → schema) and typed Socket.IO interfaces                                                                 | Contain hand-written HTTP client interfaces                                        |
| `@fokuslah/sdk`       | `packages/sdk/typescript` | Generated OpenAPI types + typed `openapi-fetch` client factory with auth/refresh middleware                                                                           | Be edited by hand in `src/generated/`                                              |
| Kotlin SDK            | `packages/sdk/kotlin`     | Generated Retrofit + kotlinx.serialization client for Android                                                                                                         | Be edited by hand in generated sources                                             |
| `@fokuslah/ui`        | `packages/ui`             | shadcn/ui primitives and shared presentational components, theme CSS, icon usage                                                                                      | Fetch data or import feature code                                                  |
| `@fokuslah/*-config`  | `packages/config/*`       | ESLint, Prettier, TypeScript, Tailwind (CSS theme), Vitest presets                                                                                                    | —                                                                                  |

## 3. Workspace Dependency Graph (allowed directions only)

```text
shared  ◀── schemas ◀── contracts ◀── sdk
  ▲           ▲            ▲           ▲
  │           │            │           │
  ├── db      │            │           │
  │   ▲       │            │           │
  │   │       │            │           │
apps/api ─────┴────────────┘           │     (api: shared, schemas, contracts, db)
apps/web ──── shared, schemas, contracts, sdk, ui
apps/extension ─ shared, schemas, contracts, sdk, ui
ui ──── (no internal deps)            config ── (no internal deps; all packages may use as devDependency)
```

Rules: packages never import apps; `db` never imports `schemas` (DB enums come from `shared`); `ui` never imports `sdk`/`schemas`; cycles are forbidden (enforced by ESLint `import/no-cycle` and Turborepo graph).

The Android and web profile editors use their generated SDKs against the same P2 enforcement contract. The Android widget/tile are local observers. Usage aggregates are not SDK or telemetry payloads; the proposed pickup relay has its own approval gate.

## 4. Source of Truth Chain

```text
packages/shared  (enum value tuples, limits, error codes)
   ├──▶ packages/db       pgEnum(...) built from the same tuples
   └──▶ packages/schemas  z.enum(...) built from the same tuples; request/response/realtime schemas
            └──▶ apps/api  nestjs-zod DTOs (createZodDto) ──▶ OpenAPI document
                                   └──▶ packages/contracts/openapi.json (generated, committed)
                                          ├──▶ packages/sdk/typescript/src/generated/schema.d.ts (generated, committed)
                                          └──▶ packages/sdk/kotlin (generated at Gradle build, not committed)
```

Changing an API shape = change the Zod schema → run `pnpm generate` → commit regenerated artifacts. See [standards/openapi.md](../standards/openapi.md).

## 5. Key Runtime Flows

### 5.1 Monitored focus session (P1)

1. Web `/focus/prepare`: loads calibration profile (REST), runs benchmark locally, optional screen share + Companion Offer accepted on the user's Android phone (hand detection).
2. Countdown ends → `POST /focus-sessions` → API transaction (state + events) → `session:updated` to `user:{id}`.
3. Web registers as host (`session:host`), heartbeats every 15 s, runs MediaPipe face/gaze in a worker, screen checks on reviewed significant local change (bound production remains heartbeat-only until clearance), eligible-time heartbeat or fresh confirmation (`POST /screen-checks` → AI provider), the Android camera companion streams `companion:signal`.
4. Violation engine (pure TS) confirms violations → `POST /focus-sessions/:id/distractions` (+ `auto-pause`).
5. Timer reaches 0 → `advance`. Stop → `end` → metrics (shared function) → `daily_stats`/`hourly_stats` → goals → notifications → `session:ended`.

### 5.2 Enforcement sync (browser and Android P1)

Any trigger (BR-ENF / FR-ENF-02) → `EnforcementService.recompute(userId)` → `computeEnforcementState` (shared) → store version in Redis → `enforcement:state` via Socket.IO (browser P1) + FCM data message (Android, behind `FEATURE_ENFORCEMENT`) → extension updates DNR rules / Android service updates allowed set → `enforcement:ack` → host status.

In P2, the resolved profile supplies independent app-access and notification policy. The Android listener requests OS snoozes only while authorized; the widget/tile read status. Local usage suggestions and pickup sensing require separate PRV-05 reviews. If approved for pickup, only derived transitions from one paired Android installation reach the bound desktop host: it alone correlates camera episodes, confirms violations and requests automatic timer commands. No change to the P1 flows.

### 5.3 Planning projects on the task hierarchy (P3)

A planning project is a root `Task` with subtasks (CR-0020). Uploaded documents → encrypted original → local native text extraction or server OCR for printed pages/photos → encrypted extracted text. The configured text-only `AiProvider` returns a structured draft (subtasks, project deadline and optional stage proposals); it never receives source images. The owner reviews stages/subtasks and confirms targets before the pure calendar scheduler places blocks. Rebalance compares the next eligible stages across projects by effective deadline, preserving protected work; unstaged plans retain project deadline ordering.

### 5.4 Calendar inputs (P1)

Any change to availability, fixed/flexible blocks, events, or task blocks → enqueue debounced `calendar-schedule` (flexible auto-placement) and, in P3, `rebalance` → `calendar:updated` to the user's clients.

### 5.5 Timetable import (P3)

Behind `FEATURE_AI_PLANNING`, the owner previews a local file and its conflicts, then explicitly commits selected rows. Revalidate inputs and owner, insert exact weekly fixed blocks or individual calendar events atomically, and invalidate the affected calendar range only for new rows. No change to M5 calendar CRUD, no subscriptions and no AI call for import.

## 6. Cross-Cutting Decisions

| Concern                    | Decision                                                                                                                                                | Record                                                                                |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Monorepo                   | Turborepo + pnpm workspaces                                                                                                                             | ADR 0001                                                                              |
| API contract               | OpenAPI generated from NestJS, SDKs generated                                                                                                           | ADR 0002, 0008                                                                        |
| ORM                        | Drizzle + PostgreSQL                                                                                                                                    | ADR 0003                                                                              |
| Validation                 | Zod everywhere                                                                                                                                          | ADR 0004                                                                              |
| Zod↔Nest↔OpenAPI           | `nestjs-zod`                                                                                                                                            | ADR 0007                                                                              |
| Backend                    | NestJS on Express platform                                                                                                                              | ADR 0005                                                                              |
| Auth                       | JWT access + rotating hashed refresh tokens, legacy email/password and default-off Firebase Web broker                                                                                        | ADR 0006, ADR 0032, ADR 0033                                                                    |
| Realtime & jobs            | Socket.IO + Redis adapter; BullMQ on Redis                                                                                                              | ADR 0009                                                                              |
| Attention monitoring       | MediaPipe Tasks Vision on-device (web: face/gaze; Android camera companion: hands and phone)                                                            | ADR 0010, ADR 0022                                                                    |
| AI                         | Vercel AI SDK, provider chosen by env; hybrid screen monitoring                                                                                         | ADR 0011; browser delivery timing: [ADR 0020](../adr/0020-browser-signal-delivery.md) |
| Local screen-change worker | Self-hosted Transformers.js worker; production staging gated                                                                                            | [ADR 0021](../adr/0021-local-screen-change-worker.md)                                 |
| P3 timetable parser        | File-only import approved; parser selection pending                                                                                                     | [ADR 0025 (proposed)](../adr/0025-timetable-import-parser.md)                         |
| Registrable domains        | Offline PSL with private suffixes and IDN-to-ASCII                                                                                                      | [ADR 0027](../adr/0027-offline-registrable-domains.md)                                |
| P3 planner document OCR    | Server-only extraction approved; renderer, runtime and language assets pending                                                                          | [ADR 0026 (proposed)](../adr/0026-server-document-ocr.md)                             |
| Extension                  | WXT (Vite)                                                                                                                                              | ADR 0012                                                                              |
| Android                    | Compose + MVVM + Hilt + Retrofit + Room + DataStore                                                                                                     | ADR 0013                                                                              |
| Files                      | Local encrypted storage in `fokuslah-data/`                                                                                                             | ADR 0014                                                                              |
| Video rooms                | Self-hosted LiveKit                                                                                                                                     | ADR 0015                                                                              |
| Push                       | Web Push (VAPID) + FCM                                                                                                                                  | ADR 0016                                                                              |
| Deployment                 | Docker Compose on a VPS behind Caddy                                                                                                                    | ADR 0017                                                                              |
| i18n                       | next-intl; `en`, `ms`, `zh-CN`                                                                                                                          | ADR 0018                                                                              |
| Icons & static assets      | Tabler via Iconify Tailwind plugin (build-time CSS); generated Android vector drawables; self-hosted fonts/models/media; no third-party client requests | ADR 0019                                                                              |
| Landing-page motion        | framer-motion, marketing surface only, transform/opacity only, reduced-motion aware                                                                     | ADR 0028                                                                              |
| SCREEN privacy veto | Fixed first-party text projections, transient on-device comparison; fallback requires a working filter | [ADR 0029](../adr/0029-browser-only-screen-veto.md) |
| Bound visual change scheduling | Pure JS non-image candidate, exact comparison only on synthetic pairs | [ADR 0031](../adr/0031-model-free-screen-change.md) |

## 7. Technology Versions (major versions pinned at Milestone M0)

| Technology                 | Major                         | Notes                                                                     |
| -------------------------- | ----------------------------- | ------------------------------------------------------------------------- |
| Node.js                    | 22 LTS                        | `engines.node: ">=22 <23"`, `.nvmrc`                                      |
| pnpm                       | as in root `packageManager`   | Do not change without approval                                            |
| TypeScript                 | 5.x                           | `strict: true` everywhere                                                 |
| Next.js / React            | 16 / 19                       | App Router; `proxy.ts` (not `middleware.ts`); ESLint CLI (no `next lint`) |
| Tailwind CSS               | 4                             | CSS-first config; shadcn/ui CLI for v4                                    |
| NestJS                     | 11                            | Express platform                                                          |
| Zod                        | 4                             | `nestjs-zod` 5                                                            |
| Drizzle ORM / drizzle-kit  | latest stable at M0           | `casing: 'snake_case'`                                                    |
| PostgreSQL / Redis         | 16 / 7                        | Docker images `postgres:16-alpine`, `redis:7-alpine`                      |
| TanStack Query / Zustand   | 5 / 5                         |                                                                           |
| Socket.IO                  | 4                             | Server + `socket.io-client`; Java client on Android                       |
| BullMQ                     | 5                             | `@nestjs/bullmq`                                                          |
| tldts                      | 6.1.86 (exact)                | Bundled offline Public Suffix List for shared target validators           |
| Screen-change worker       | Transformers.js 4.3.2 (exact) | Vision-only q8; pinned transitive ORT Web, WASM only                      |
| Vitest / Playwright        | latest stable at M0           |                                                                           |
| WXT                        | latest stable at M0           |                                                                           |
| Kotlin / AGP / Compose BOM | latest stable at M0           | Version catalog `gradle/libs.versions.toml`                               |

Upgrading a **major** version of any row requires explicit approval (AGENTS.md).

## 8. Approved Dependencies

The modular Firebase Auth Web SDK is approved only for the broker auth routes (CR-0025 / ADR 0032).

ADR 0021 approves `@huggingface/transformers@4.3.2` for the dedicated web screen-change worker only. Its checksum-pinned vision graph, processor, JS loader and WASM must be self-hosted. Production staging remains gated on privacy, redistribution and device review.

Only the packages below may be added (plus their `@types/*`). Anything else requires approval (AGENTS.md). "P2+" means install when that phase starts.

| Workspace                 | Runtime                                                                                                             | Dev                                                                                                                                                                                                                                                                         |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| root                      | —                                                                                                                   | `turbo`, `typescript`, `prettier`, `tsx`, `eslint` (flat config), `typescript-eslint`, `eslint-plugin-import-x`, `eslint-config-prettier`, `openapi-typescript`, `@iconify-json/tabler`, `@iconify/utils`, `svg2vectordrawable` (Android icon generator in `tools/codegen`) |
| `packages/shared`         | `date-fns`, `@date-fns/tz`, `tldts`                                                                                 | `vitest`                                                                                                                                                                                                                                                                    |
| `packages/schemas`        | `zod` (v4)                                                                                                          | `vitest`                                                                                                                                                                                                                                                                    |
| `packages/db`             | `drizzle-orm`, `postgres`                                                                                           | `drizzle-kit`, `tsx`                                                                                                                                                                                                                                                        |
| `packages/contracts`      | `zod` (types only via schemas)                                                                                      | —                                                                                                                                                                                                                                                                           |
| `packages/sdk/typescript` | `openapi-fetch`                                                                                                     | `openapi-typescript`                                                                                                                                                                                                                                                        |
| `packages/ui`             | `react`/`react-dom` (peer), Radix primitives pulled by shadcn, `class-variance-authority`, `clsx`, `tailwind-merge` | `tailwindcss`, `@iconify/tailwind4`, `@iconify-json/tabler`                                                                                                                                                                                                                 |

**Not allowed (client-side network or duplicate icon systems):** `@iconify/react`, `@iconify/iconify`, `iconify-icon`, `lucide-react`, `@tabler/icons-react`, `@tabler/icons-webfont`, `react-icons`, `next/font/google`, any CDN `<script>`/`<link>`. See [ADR 0019](../adr/0019-offline-icons-and-assets.md).
| `apps/api` | `@nestjs/{common,core,platform-express,swagger,jwt,websockets,platform-socket.io,throttler,event-emitter,bullmq}`, `nestjs-zod`, `zod`, `bullmq`, `ioredis`, `socket.io`, `@socket.io/redis-adapter`, `@nest-lab/throttler-storage-redis`, `nestjs-pino`, `pino`, `pino-http`, `helmet`, `cookie-parser`, `bcrypt`, `nodemailer`, `web-push`, `ai`, `@ai-sdk/anthropic`, `@ai-sdk/google`, `@ai-sdk/openai`, `file-type`, `date-fns`, `@date-fns/tz`, `reflect-metadata`, `rxjs`; `firebase-admin` (FCM, P1 since CR-0013); P3+: `unpdf`, `mammoth`; P4+: `livekit-server-sdk` | `@nestjs/cli`, `@nestjs/testing`, `vitest`, `unplugin-swc`, `@swc/core`, `supertest`, `socket.io-client` (realtime e2e), `pino-pretty` |
| `apps/web` | `next`, `react`, `react-dom`, `@tanstack/react-query`, `zustand`, `react-hook-form`, `@hookform/resolvers`, `next-intl`, `recharts`, `date-fns`, `@date-fns/tz`, `socket.io-client`, `@mediapipe/tasks-vision`, `qrcode`, `@dnd-kit/core`, `@dnd-kit/sortable`, `@fontsource-variable/inter`, `@fontsource-variable/plus-jakarta-sans`, `framer-motion` (marketing surface only, ADR 0028); P4+: `livekit-client` (optionally `@livekit/components-react`) | `tailwindcss`, `@tailwindcss/postcss`, `@iconify/tailwind4`, `@iconify-json/tabler`, `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/user-event`, `@playwright/test`, `@axe-core/playwright`, `esbuild`, `eslint-plugin-i18next`, `@tanstack/react-query-devtools` |
| `apps/extension` | `wxt`, `@wxt-dev/module-react`, `react`, `react-dom`, `socket.io-client`, `zod` | `tailwindcss`, `@tailwindcss/vite`, `vitest`, `@playwright/test` |
| `apps/android` | see [android.md §1](./android.md#1-stack) | JUnit, Turbine, MockWebServer, AndroidX Test, Compose UI test, UiAutomator |

Removed from the scaffold: `passport`, `passport-jwt`, `@nestjs/passport` (JWT verified with `@nestjs/jwt` in `JwtAuthGuard`), `dotenv` (env loaded by Nest config / Node `--env-file`), `swagger-ui-express` is kept only as a transitive of `@nestjs/swagger`. **`lucide-react` is not allowed**: after adding a shadcn component, replace its Lucide icons with Tabler Iconify classes.

**Not approved additions:** [ADR 0023 (proposed)](../adr/0023-android-status-widget.md) compares platform widgets with Jetpack Glance; [ADR 0024 (proposed)](../adr/0024-android-pickup-runtime.md) evaluates a session-limited sensor runtime and bound signal path. Neither admits a new dependency, grants permission or relaxes PRV-05.

**P3 evaluation only:** [ADR 0025](../adr/0025-timetable-import-parser.md) and [ADR 0026](../adr/0026-server-document-ocr.md) do not approve adding an iCalendar parser, OCR engine, PDF rasterizer or language asset to this list. Existing PDF/DOCX text extraction and configured planning-provider dependencies remain unchanged.

## 9. Detailed Architecture Documents

| Area                                  | Document                               |
| ------------------------------------- | -------------------------------------- |
| REST API, errors, pagination, codegen | [api.md](./api.md)                     |
| Realtime (Socket.IO)                  | [realtime.md](./realtime.md)           |
| Authentication & tokens               | [auth.md](./auth.md)                   |
| Database                              | [database.md](./database.md)           |
| Web frontend & PWA                    | [frontend.md](./frontend.md)           |
| On-device monitoring engine           | [monitoring.md](./monitoring.md)       |
| AI integration                        | [ai.md](./ai.md)                       |
| File storage                          | [storage.md](./storage.md)             |
| Browser extension                     | [extension.md](./extension.md)         |
| Android                               | [android.md](./android.md)             |
| Deployment & environments             | [deployment.md](./deployment.md)       |
| Logging, health, auditing             | [observability.md](./observability.md) |
