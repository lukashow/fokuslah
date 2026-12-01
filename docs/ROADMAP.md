# Roadmap — Fokuslah!

> **Authority:** Delivery order. Product scope per phase is defined in [product/scope.md](./product/scope.md); feature specs in [features/](./features/README.md). This file defines **milestones (M)** and **work packages (WP)** in execution order with completion criteria.
>
> **For agents:** Work on the first eligible incomplete work package in the delivery order below (WP IDs are stable, not priorities) unless the user assigns a specific one. A WP is done only when its _Done when_ list is satisfied and the Definition of Done in AGENTS.md is met. Record status in [PROJECT_STATE.md](./PROJECT_STATE.md), not here. Do not start a later phase's features early (feature flags stay off). Each WP is delivered as a series of small commits (AGENTS.md §9).

## Phase Overview

| Phase                                 | Milestones                            | Release  | Feature flags enabled at release                             |
| ------------------------------------- | ------------------------------------- | -------- | ------------------------------------------------------------ |
| P1 — MVP: Core Focus Accountability   | M0 → M1 → M2 → M3 → M4 + M7 → M5 → M6 | `v1.0.0` | `FEATURE_BROWSER_ENFORCEMENT` (browser only; core unflagged) |
| P2 — Android Productivity Enforcement | M8                                    | `v2.0.0` | `FEATURE_ENFORCEMENT`                                        |
| P3 — AI Planner                       | M9–M10                                | `v3.0.0` | `FEATURE_AI_PLANNING`                                        |
| P4 — Social                           | M11–M12                               | `v4.0.0` | `FEATURE_SOCIAL`                                             |
| P5 — Full Native Android              | M13                                   | `v5.0.0` | —                                                            |
| P6 — TBD                              | —                                     | —        | —                                                            |

---

## Phase 1

### M0 — Foundation (no product features)

| WP                       | Scope                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Done when                                                                                                                                                                                                            |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M0-01 Toolchain          | Node 22 (`.nvmrc`, engines), commit `pnpm-lock.yaml`, ESLint flat config in `packages/config/eslint` (typescript-eslint strict, import-x incl. `no-cycle`, `no-console`, `no-restricted-imports` per ADR 0019, prettier), Prettier config wired via root `prettier` key, per-package `lint`, `typecheck` (`tsc --noEmit`), `test` scripts; Turborepo tasks `lint`, `typecheck`, `test`, `build`, `generate`; root scripts listed in AGENTS.md §4                                                                                                               | `pnpm install && pnpm lint && pnpm typecheck && pnpm test && pnpm build` all pass on a clean clone                                                                                                                   |
| M0-02 Upgrades & UI base | Zod 4, Next.js 16, Tailwind 4 (CSS-first, theme in `packages/ui/src/styles/theme.css`), shadcn/ui initialized for `packages/ui` and `apps/web`, `@iconify/tailwind4` + `@iconify-json/tabler`, icon registry + `<Icon>` component (ADR 0019), `@fontsource-variable/inter` + `@fontsource-variable/plus-jakarta-sans`; remove `@iconify/react` and `lucide-react` usage                                                                                                                                                                                        | Web builds; a shadcn `Button` from `@fokuslah/ui` renders with `<Icon name="…" />`; built CSS contains the icon and no request leaves the origin                                                                     |
| M0-03 Shared packages    | `shared`: `as const` enum tuples for all P1 enums, `limits.ts` (feature-rules §13), `error-codes.ts`, `routes.ts`, `feature-flags.ts`, `notification-types.ts`, `icons.ts`; remove team/project constants and TS `enum`s. `schemas`: domain-key folders, `common` helpers (`paginated`, `isoDateTime`, `IdParam`, `ErrorResponse`), auth & users schemas. `contracts`: delete hand-written interfaces, add `src/realtime/events.ts` skeleton. `shared/domain`: stubs with signatures for `computeSessionMetrics`, session machine, periods (implemented in M2) | Packages build; no team/workspace code, no `projects` module/table/schema/route, and no `OWNER`/`MEMBER`/`GUEST` roles remain in code (legitimate uses: `SessionCategory.PERSONAL_PROJECT`, `LargeTaskType.PROJECT`) |
| M0-04 Database           | Rewrite `packages/db` per architecture/database.md (P1 tables only, including browser registry/enforcement and calendar tables and `btree_gist`), `casing: 'snake_case'`, `createDb()` factory, enums from shared, first migration, idempotent seeds (admin, presets, media assets); delete scaffold `sessions/teams/projects`                                                                                                                                                                                                                                 | `pnpm db:migrate && pnpm db:seed` twice succeeds on a fresh DB                                                                                                                                                       |
| M0-05 API skeleton       | Move code into `apps/api/src/`, path aliases, env validation (`config/env.ts`), Clock, `AppException` + error filter + catalog, nestjs-zod pipe/serializer, `@ApiErrors`, pino logging with redaction, helmet, cookie-parser, CORS, throttler (Redis), Redis/BullMQ/Socket.IO infrastructure skeletons, health endpoints, `openapi.ts`; remove passport and scaffold mock auth; Vitest unit + e2e configs with SWC; e2e harness (test DB, FakeClock, Mailpit client)                                                                                           | `GET /api/v1/health/ready` 200 with infra up; `pnpm test:e2e:api` runs a health e2e test                                                                                                                             |
| M0-06 Codegen            | `scripts/generate-openapi.ts`, `scripts/generate-sdk.ts`, `tools/codegen/android-icons.ts`, root `pnpm generate` and `pnpm generate:icons`; `@fokuslah/sdk` with `createApiClient` + refresh middleware; Kotlin SDK Gradle project with OpenAPI Generator (package `com.stuckqueuevalley.fokuslah.sdk`)                                                                                                                                                                                                                                                        | `pnpm generate` produces deterministic output; running twice yields no diff                                                                                                                                          |
| M0-07 Web skeleton       | `[locale]` routing with next-intl (en, ms, zh-CN), `proxy.ts` (incl. CSP nonce), providers (Query, Auth, Realtime, Theme), `lib/api-client.ts`, `lib/env.ts`, app shell layout, rename `features/*` folders to domain keys (delete `projects`, `teams`), PWA manifest (`app/manifest.ts`) + minimal SW build, Vitest (jsdom) + Playwright config incl. `no-external-requests.spec.ts`, `pnpm i18n:check`                                                                                                                                                       | Landing page in 3 locales; Playwright smoke and no-external-requests pass in Chromium                                                                                                                                |
| M0-08 Infra & CI         | `docker-compose.yml` (postgres with test DB init, redis, mailpit; no `version` key), `.env.example` per deployment.md §4, `.gitignore` adds `fokuslah-data/`, `.env*` rules, CI workflows per deployment.md §5 (extension jobs by the P1 M4/M7 gate; Android jobs at M8), README rewrite                                                                                                                                                                                                                                                                       | CI green on a PR                                                                                                                                                                                                     |

### M1 — Identity & Accounts

| WP                                          | Spec                                                                                                                       | Done when                                                                      |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| M1-01 Auth                                  | [features/auth.md](./features/auth.md)                                                                                     | AC-AUTH-01…11 pass                                                             |
| M1-02 Notifications core                    | [features/notifications.md](./features/notifications.md) (in-app, email, DND/throttle logic; Web Push in M6)               | AC-NTF-01, 03, 06, 07 pass; email templates for P1 critical types in 3 locales |
| M1-03 Users, preferences, goals, onboarding | [features/users.md](./features/users.md) (the `WEEK` step is a skippable placeholder until M5; deletion/export jobs in M6) | AC-USR-01…05, 09 pass                                                          |

### M2 — Tasks, Focus Sessions & Analytics

| WP                                                                                               | Spec                                                                                                                             | Done when                                                             |
| ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| M2-01 Shared domain logic                                                                        | BR-SES, BR-PRD (incl. BR-PRD-11), BR-GOAL, period math, `buildSessionDefaults` in `packages/shared/src/domain` + vectors fixture | Vectors V1–V9 and session-machine tests pass; coverage thresholds met |
| M2-02 Tasks                                                                                      | [features/productivity-tools.md](./features/productivity-tools.md) §A (incl. `/tasks/panel`)                                     | AC-TLS-01…03 pass                                                     |
| M2-03 Focus sessions API + realtime + watchdog (incl. session tasks)                             | [features/focus-sessions.md](./features/focus-sessions.md) (`taskBlockId` validation lands in M5)                                | AC-SES-01…14, 16 pass                                                 |
| M2-04 Focus sessions web (setup with task picker, active page with task panel, summary, history) | same                                                                                                                             | AC-SES-12, 17 + Playwright session flow pass                          |
| M2-05 Analytics & dashboard                                                                      | [features/analytics.md](./features/analytics.md) (schedule adherence and "Today's plan" land in M5)                              | AC-ANL-01…08 pass                                                     |

### M3 — Attention Monitoring

| WP                                                         | Spec                                                                   | Done when                                                                                        |
| ---------------------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| M3-01 Hidden-tab spike                                     | [architecture/monitoring.md](./architecture/monitoring.md) §5, §8      | Spike table filled for Chrome, Edge, Firefox; chosen strategy confirmed or escalated to the user |
| M3-02 Engine (pure)                                        | BR-MON-*, monitoring.md §2                                             | Engine unit tests for every BR-MON rule                                                          |
| M3-03 Worker + MediaPipe + calibration + profiles          | [features/attention-monitoring.md](./features/attention-monitoring.md) | AC-ATT-01…05, 08 pass; manual checklist executed once                                            |
| M3-04 Pairing codes + phone camera companion               | [features/device-pairing.md](./features/device-pairing.md) (P1 parts)  | AC-DEV-01, 02, 04, 05, 07 and AC-ATT-07 pass                                                     |
| M3-05 Alerts, overlay, auto-pause integration, Mini window | attention-monitoring FR-ATT-05…08                                      | AC-ATT-06, 09 pass                                                                               |

### M4 — Screen Monitoring

| WP                                                                        | Spec                                                                                                       | Done when                                                                                                                                                         |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M4-01 AI infrastructure + quotas + mock provider                          | [architecture/ai.md](./architecture/ai.md)                                                                 | Mock and one approved real provider configurable; verify context-minimized prompt, retention assurance, 600/day quota, confirmation charge and uncharged failures |
| M4-02 Distraction targets + presets (+ admin presets/media UI)            | [features/screen-monitoring.md](./features/screen-monitoring.md), [features/admin.md](./features/admin.md) | AC-SCR-07, AC-ADM-01…05 pass                                                                                                                                      |
| M4-03 Screen checks API + client capture + violations (multi-task prompt) | screen-monitoring                                                                                          | AC-SCR-01…06, 09 and AC-SCR-12…14 pass, including worker-failure heartbeat, fresh confirmation, bounded RAM lifetime and no remote assets                         |

### M7 — Browser Extension & Server Enforcement

| WP                                                                                      | Spec                                                       | Done when                                                                                                                                    |
| --------------------------------------------------------------------------------------- | ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| M7-01 Enforcement domain logic + API + state push                                       | [features/enforcement.md](./features/enforcement.md)       | AC-ENF-01, 05…08 pass                                                                                                                        |
| M7-02 Devices registry + presence                                                       | [features/device-pairing.md](./features/device-pairing.md) | AC-DEV-06 pass                                                                                                                               |
| M7-03 Extension rebuild on WXT (auth, popup, background, DNR, blocked page, intercepts) | [architecture/extension.md](./architecture/extension.md)   | AC-ENF-02…04 and AC-ENF-11 pass (built Chromium, Firefox manual QA for permissions/nudges)                                                   |
| M7-04 Tab signals → DISTRACTING_SITE                                                    | screen-monitoring FR-SCR-08                                | AC-SCR-08, AC-SCR-10, AC-SCR-11 and AC-SCR-15 pass with the bound installation; test suppression/enrichment and disconnect with pending work |
| M7-05 Web blocking settings UI                                                          | enforcement §3                                             | Playwright settings flow passes, including separate revocable enrichment and nudge settings in all three locales                             |

**Joint P1 acceptance — required before M5 and again at M6-06.** M4-02 supplies targets to M7-01; M7-02 supplies browser identity to M7-03. M4-03 and M7-03 meet at M7-04; M7-05 verifies the integrated settings. Complete every M4 and M7 row, mock-provider API/privacy tests, Chromium capture + extension flow, Firefox install/permission/revocation/reconnect QA, package/store readiness, and browser-on/Android-off isolation. Include the shared Android calculation vectors in M7-01, not Android client delivery. Browser loss must not penalize productivity. Verify cold/warm/missing assets and privacy sinks, provider retention and model redistribution, minimum-hardware performance and store disclosures. ADR 0021 must be separately accepted before adding a frontend inference dependency. A late browser gate delays v1.

### M5 — Calendar & Time Planning

| WP                                                                                                      | Spec                                                            | Done when                                                        |
| ------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- | ---------------------------------------------------------------- |
| M5-01 Scheduling core (pure): expansion, free time, overlap checks, flexible auto-placement             | [features/calendar.md](./features/calendar.md), BR-CAL-*        | Unit tests incl. DST zones and AC-CAL-01, 02, 04, 05 pass        |
| M5-02 Calendar API: availability, fixed, flexible, events, placements, aggregated view, free time, jobs | calendar                                                        | AC-CAL-03, 06, 09 pass                                           |
| M5-03 Task blocks + sessions from blocks + missed job + reminders                                       | calendar FR-CAL-06/07, focus-sessions FR-SES-01 (`taskBlockId`) | AC-CAL-07, 08, 11 and AC-SES-15 pass                             |
| M5-04 Calendar web: day/week/month views, drag & drop, setup wizard, onboarding `WEEK` step             | calendar §3, §8                                                 | AC-CAL-10 + setup Playwright flow pass; accessibility scan clean |
| M5-05 Dashboard "Today's plan" + schedule adherence analytics                                           | analytics FR-ANL-11                                             | AC-ANL-09 pass                                                   |

### M6 — Productivity Tools, PWA & Release 1.0

| WP                                             | Spec                                                                                       | Done when                                                                       |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| M6-01 Habits                                   | productivity-tools §C                                                                      | AC-TLS-04…06 pass                                                               |
| M6-02 Hydration                                | productivity-tools §D                                                                      | AC-TLS-09 pass                                                                  |
| M6-03 Ambience (music, backgrounds, YouTube)   | productivity-tools §E                                                                      | AC-TLS-07, 08 pass; licenses recorded                                           |
| M6-04 Web Push + service worker + PWA install  | notifications FR-NTF-03, frontend.md §11                                                   | AC-NTF-02, 04, 05 pass                                                          |
| M6-05 Account deletion, export, retention jobs | users FR-USR-10/11, BR-DATA-02, storage.md                                                 | AC-USR-06…08 pass                                                               |
| M6-06 Hardening & release                      | security.md checklist, accessibility scans, i18n complete, deployment (`deploy/`) prepared | Joint M4/M7 gate signed off; all P1 ACs green in CI; `v1.0.0` tagged by a human |

---

## Phase 2

### M8 — Android Companion & Release 2.0

The release remains Phase 2 only, behind `FEATURE_ENFORCEMENT`. The browser-only flag never exposes Android APIs, settings or signals. Follow the row order below; M8-04 stays last despite its number. All new surfaces are opt-in where specified.

| WP                                                     | Spec                                                                                                                            | Done when                                                                                                                                                                                                                                                                                                                                                                                                   |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M8-01 Android foundation                               | [Android architecture](./architecture/android.md)                                                                               | Launcher and source sets are repaired; Hilt, generated SDK, generated icons and login use the generated client (AC-AND-07) and pass debug assembly, JVM tests and lint in CI. No pickup sensing is armed at setup.                                                                                                                                                                                          |
| M8-02 Pairing, FCM and companion status                | [Pairing](./features/device-pairing.md), [Android](./features/android-app.md)                                                   | QR/deep links, same-owner registration and revocation pass AC-DEV-03/06 and the manual checklist. After the widget decision, verify AC-AND-11/12: optional widget/tile add, remove, refresh, signed-out, no-goal, offline and expired states; no effect when absent.                                                                                                                                        |
| M8-05 Android profiles and optional local insights     | [Enforcement](./features/enforcement.md), [Android](./features/android-app.md)                                                  | AC-AND-10 and AC-ENF-12/13: default migration and legacy client, Web/Android edits, caps, fallback and owner isolation. Separately gate AC-AND-08 on Usage Access privacy clearance; test denial/revocation and no usage data in app storage, logs or network.                                                                                                                                              |
| M8-03 App blocking, notification holding and unlocks   | [Enforcement](./features/enforcement.md), [Android](./features/android-app.md)                                                  | AC-AND-01…04, AC-ENF-09/10: independent notification and app policies, critical exceptions, original OS redelivery, no summary or repost, fail-open expiry. Measure and disclose the maximum lag from loss of focus lock for supported devices, including early end and overrides. No demonstrated bound → do not ship holding.                                                                             |
| M8-06 Desktop-session pickup and background resilience | [Monitoring](./features/attention-monitoring.md), [Android](./features/android-app.md), [pairing](./features/device-pairing.md) | Before pickup, clear its own privacy and runtime/relay decisions. AC-AND-09/13, AC-ATT-10/11, AC-DEV-08 and regression of AC-ATT-06/AC-SES-09: one host-confirmed episode with correct union, grace and recovery. Exercise Doze, screen off, process death, reboot, grant loss, stale signals and OEM power saving on stock and non-stock physical devices; record latency, missed events and power impact. |
| M8-04 Release                                          | [Testing](./standards/testing.md), [deployment](./architecture/deployment.md)                                                   | Re-test surfaces against real enforcement and with neither installed; complete en/ms/zh-CN disclosures, accessibility, store readiness, P1 regression and flag-off tests. Record privacy/ADR decisions, supported-device evidence, lag and any explicitly deferred slices before human sign-off and human `v2.0.0` tag.                                                                                     |

> **Open decisions:** M8-02's widget renderer and M8-06's sensing/relay require separate accepted ADRs. M8-05 usage and M8-06 pickup must each fit **unchanged PRV-05** before real-data processing; defer the affected slice otherwise. Background evidence loss must not create or prolong a pickup penalty. No P1 gate or release flag changes here.

---

## Phase 3

### M9 — Large Tasks & Analysis

| WP                                                                            | Spec                                                 | Done when                  |
| ----------------------------------------------------------------------------- | ---------------------------------------------------- | -------------------------- |
| M9-01 Storage service                                                         | [architecture/storage.md](./architecture/storage.md) | AC-PLN-02 pass             |
| M9-02 Large tasks + documents + extraction                                    | [features/planner.md](./features/planner.md)         | AC-PLN-01 pass             |
| M9-03 Analysis job (deadline + breakdown) + review UI + deadline confirmation | planner §3.2, BR-PLN-01…03                           | AC-PLN-03, 04, 11, 12 pass |

### M10 — Scheduling & Release 3.0

| WP                                                                                | Spec         | Done when                  |
| --------------------------------------------------------------------------------- | ------------ | -------------------------- |
| M10-01 Spread scheduler + preview + accept & schedule                             | BR-PLN-04…08 | AC-PLN-05…07 pass          |
| M10-02 Rebalance (multi-task, triggers, nightly)                                  | BR-PLN-09/10 | AC-PLN-08, 09 pass         |
| M10-03 Progress, completion, deadline reminders, planner UI, calendar integration | BR-PLN-11…14 | AC-PLN-10, 13 pass         |
| M10-04 Release                                                                    | —            | `v3.0.0` tagged by a human |

---

## Phase 4

### M11 — Study Rooms

M11-01 LiveKit infra + token endpoint (AC-SOC-09) · M11-02 Rooms API + realtime (AC-SOC-01…03, 10) · M11-03 Room UI + video + timer follow (AC-SOC-04).

### M12 — Leaderboards, Achievements & Release 4.0

M12-01 Public profile prefs + leaderboards job/UI (AC-SOC-05, 06) · M12-02 Streaks + freezes (AC-SOC-07) · M12-03 Achievements + records (AC-SOC-08) · release `v4.0.0`.

---

## Phase 5

### M13 — Full Native Android & Release 5.0

Implement the parity matrix in [features/android-app.md §3](./features/android-app.md#3-phase-5-full-app-parity-matrix) feature by feature in this order: auth/onboarding → tasks & focus sessions host (with task panel) → calendar → analytics → tools → monitoring (optional) → planner → social. AC-AND-05…07 pass. Release `v5.0.0`.

## Phase 6

Reserved. Do not implement anything for Phase 6 without a new scope document.
