# Project State — Fokuslah!

> **Purpose:** The single place that records what is actually built. Agents MUST read this before starting work and MUST update it when a work package (WP) changes status.
>
> **Update rules:**
>
> - Change a WP status only with evidence (tests/commands that passed). Allowed statuses: `Not started`, `In progress`, `Blocked`, `Done`.
> - Update **Last updated** and add a line to the **Status log** (newest first, max 20 lines; older lines are deleted).
> - Keep **Active Work** (§2a) accurate: add a row when work on an item starts or pauses, clear it when the item is done.
> - Add discovered defects to **Known issues** with the WP that will fix them; remove them when fixed.
> - Do not duplicate requirements here; link to specs.

**Team:** Stuck Queue Valley
**Current phase:** Phase 1 — MVP foundation in progress
**Current milestone:** M0 — Foundation
**Last updated:** 2026-12-01

## 1. Summary

M0-01 through M0-07 are complete. M0-08 Infra & CI is implemented and verified locally; M0 remains open until a human obtains a green pull request. The localized public landing, API health checks, database and generated SDKs are available. No authentication or monitoring feature is enabled. The separate M8-01 Android launcher issue remains open.

## 2. Work Package Status

| WP                    | Status      | Notes                                                                                                                                                               |
| --------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M0-01 Toolchain       | Done        | 8 commits; `pnpm lint`, `typecheck`, `format:check`, `test`, `build` pass (Node 24 local; CI targets 22)                                                            |
| M0-02 Upgrades        | Done        | 8 commits; Next 16/React 19, Tailwind 4, Zod 4, theme + Tabler registry/`<Icon>`, shadcn Button, local fonts. Checks pass; prod CSS has 0 external URLs             |
| M0-03 Shared packages | Done        | 8 commits; enum tuples + domain stubs, limits, error catalog, routes/flags, notification/icon catalogs, schemas (common/auth/users), realtime skeleton. Checks pass |
| M0-04 Database        | Done        | 39 P1 tables; 3 migrations; repeat seed and live ownership/calendar checks passed on fresh PostgreSQL 16.                                                           |
| M0-05 API skeleton    | Done        | Compiled readiness 200 on PostgreSQL/Redis/writable storage; 36 API unit and 10 real e2e tests pass.                                                                |
| M0-06 Codegen         | Done        | Deterministic OpenAPI/TS/55 icons; 13 TS SDK tests, 3 Kotlin JVM tests, Android debug assembly. Pre-existing M8-01 lint error recorded by agreement.                |
| M0-07 Web skeleton    | Done        | Landing in 3 locales; 16 web unit tests, 8 Chromium tests and 3 i18n checker tests passed. Anonymous landing made no third-party requests or socket connections.    |
| M0-08 Infra & CI      | In progress | Local stack, migrations/seed, 2 DB and 10 API integration tests, 8 Chromium tests and CI quality/build checks passed. Awaiting a green hosted PR.                   |
| M1-01 … M13           | Not started | M4 and M7 now share a P1 gate before M5; M8 remains P2. See [ROADMAP.md](./ROADMAP.md)                                                                              |

## 2a. Active Work

One row per work item currently in progress or paused (written by agents via the `fokuslah-handoff` skill; cleared when the item is done).

| Item  | Branch                | Last commit                    | Done so far                                                                   | Next step                                                                                                                                                       | Blockers / questions                | Updated    |
| ----- | --------------------- | ------------------------------ | ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- | ---------- |
| M0-08 | `feat/m0-08-infra-ci` | `de19c5b` verified local setup | All implementation steps complete; local gates and independent review passed. | Human: open the PR against the M0-07 prerequisite (or integrate it first). After Code quality, Tests and Build pass on GitHub, record the PR/run and mark Done. | Hosted acceptance not yet observed. | 2026-12-01 |

## 3. Known Issues in the Scaffold (to be fixed in M0 unless stated)

| #   | Issue                                                                                                                                                                                                          | Fix in                               |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| 4   | Resolved in M0-04: tracked migrations, lifecycle-owned DB connection and repeatable environment-backed seeds replace the DB scaffold.                                                                          | Done                                 |
| 9   | `apps/extension`: built with `tsc`, manifest points at `.ts` files, not loadable; Firefox not handled                                                                                                          | M7-03                                |
| 10  | Android app Kotlin remains outside the Gradle source sets; the manifest still references the absent MainActivity. Android app lint reports MissingClass. Version catalog and SDK namespace are fixed in M0-06. | M8-01                                |
| 13  | Release publishing workflow remains a stub; PR quality, test and build workflows are implemented in M0-08.                                                                                                     | M6-06                                |
| 15  | `AGENTS-draft.md` at the repo root is superseded by `AGENTS.md`                                                                                                                                                | Human decides whether to delete it   |
| 16  | Trunk branch is `master`; guidelines expect `main` and an initial human commit                                                                                                                                 | Human (DEVELOPER_GUIDELINES.md §2.1) |

## 4. Decisions Since Scaffold

All recorded as ADRs 0007–0019 (2026-11-30); ADR 0019 = offline Tabler icons and no third-party client requests. Also: nestjs-zod, SDK generation & contracts role, Socket.IO + Redis + BullMQ, on-device MediaPipe monitoring, AI SDK + hybrid screen monitoring, WXT, Android stack, local encrypted storage, LiveKit, Web Push + FCM, Compose-on-VPS deployment, next-intl (en/ms/zh-CN). Product decisions (individual users only — no teams/projects, email/password only, daily/weekly/monthly goals, productivity formula, retention 12 months + 30-day deletion grace, opt-in leaderboards, admin presets + AI quotas, P1 calendar with availability/fixed/flexible time and task blocks, session task selection with current-task attribution and task panel, P3 AI planner for large tasks with deterministic spreading scheduler) are reflected in `docs/product/`, `docs/business/` and `docs/features/`.

## 5. Status Log

- 2026-12-01 — **M0-08 Infra & CI implemented; hosted PR pending.** A fresh loopback-only Compose stack initialized `fokuslah_test`, replayed its initializer, ran migrations and seeded the development DB. Redis DB 15 answered PING and Mailpit passed HTTP/SMTP checks. Two database, ten API and eight Chromium integration tests passed; root lint, types, format, unit, build, i18n and generation drift passed. An empty Linux Node 22 install exposed a transitive telemetry hook; explicitly declining it made frozen installation pass without changing the lockfile. Actionlint checked all three workflows; independent review approved. No push, release, or feature-flag changes. The next action is the hosted PR gate, not M1 implementation.

- 2026-12-01 — **M0-07 Web skeleton complete.** The production landing passed eight Chromium tests, including accessibility scans in all three locales, two distinct CSP nonces on repeat requests, an active worker without cached user data, and first-party-only networking. Sixteen web unit tests and three i18n checker tests passed; 16 message keys match in every locale. Lint, typecheck, build, unit, format and docs checks passed (one pre-existing README terminology warning). Independent review approved. M1 authentication and M6-04 push/offline fallback remain separate. Next: M0-08 Infra & CI.

- 2026-12-01 — **M0-06 Codegen complete.** Two root generations were byte-identical; the drift check covered the OpenAPI contract, TS declarations and all 55 local Tabler resources. Thirteen SDK tests, five codegen tests, three Kotlin JVM tests and ten API e2e tests passed. The generated Kotlin client compiled and the Android debug APK assembled. Repository lint, typecheck, tests, build, formatting and docs checks passed; one existing docs warning. Independent review approved. By explicit agreement the unchanged M8-01 launcher lint error remains open; no rule was suppressed. Next: M0-07 Web skeleton.

- 2026-12-01 — **M0-05 API foundation complete.** The compiled Nest server returned HTTP 200 from readiness against isolated PostgreSQL 16, Redis 7, and writable storage. All 36 API unit tests and 10 API e2e tests passed, including failure isolation, validation/redaction and rate limiting. Offline generation produced identical JSON twice (2 health routes and 24 cataloged realtime schemas). Repository lint, typecheck, build, unit, format and docs checks passed; one existing README terminology warning. Independent review approved. No M1 authentication or M4/M7 implementation. Next: M0-06 Codegen.

- 2026-12-01 — **M0-04 Database complete.** All 39 P1 tables from the database inventory matched a fresh PostgreSQL 16 database. Three reviewed migrations applied. Two migrate/seed runs each left 1 verified admin, 1 preferences row, 10 presets and 1 media asset. Both rollback-only integration tests passed (ownership, companion scope, goals, calendar grid, overlap and adjacency); Drizzle reported no schema drift. Lint, typecheck, unit tests, build, format and docs checks passed locally; one existing README terminology warning. Source review approved after fixes. No runtime M4/M7 behavior shipped. Next: M0-05 API skeleton.

- 2026-12-01 — Merged `master` (CR-0002, ADR 0020, CR-0003) into `feat/m0-04-database` so commit 3/8 onwards aligns with the joint P1 screen/browser specs.
- 2026-12-01 — **M0-04 Database paused at 2/8 commits** (user request): schema helpers, PG enums from shared tuples, `createDb()` factory and the identity/auth tables (users, preferences, goals, achievements, auth sessions/rotations, action tokens, audit logs). `pnpm --filter @fokuslah/db lint/typecheck/build` pass. Resume at commit 3/8 (focus session/monitoring tables); full remaining plan is in Active Work.
- 2026-12-01 — Applied CR-0003 to the joint M4/M7 specifications, including adaptive checks, privacy suppression, optional context and nudges; ADR 0021 is proposed only. Merged CR-0002/CR-0003/ADR 0020 docs into `master`.
- 2026-12-01 — CR-0002 and timing-only ADR 0020 approved; updated v1 browser delivery, SCREEN readiness and technical-pause requirements.
- 2026-12-01 — **M0-03 Shared packages done** (8 commits): `as const` enum tuples and pure-domain stubs, tunable limits (§13), error-code catalog, routes/feature flags, notification and habit-icon catalogs, common schemas + users/auth schemas, realtime event skeleton. Removed the scaffold project/team modules, tables, schemas, contracts and hand-written SDK client. `pnpm lint`, `typecheck`, `test`, `format:check`, `build`, `docs:check` pass; `packages/ui` now tests that shared icon names exist in the registry. Review fixes added schema tests and corrected consent/timer/timezone/contract models.
- 2026-12-01 — **M0-02 Upgrades & UI base done** (8 commits): design tokens + `cn`, typed Tabler registry/`<Icon>` (offline Iconify masks), shadcn Button (cva + Slot), Zod 4 (+ `@hookform/resolvers` v7, `error.issues`), Next 16 + React 19.3, Tailwind 4 CSS-first, locally bundled Inter/Plus Jakarta Sans. Checks pass (`lint`, `typecheck`, `test`, `format:check`, `build`); production CSS has 25 inlined Tabler masks, local `.woff2` only, 0 external URLs, and the runtime smoke test made 0 external requests. Reviewer findings on docs trail, font approval, shadcn aliases, `next-env` and duplication are fixed.
- 2026-12-01 — **M0-01 Toolchain done** (8 commits): Node/pnpm engines, Prettier preset, ESLint flat config (strict TS, import-x `no-cycle`, `no-console`, ADR 0019 bans), per-workspace `lint`/`typecheck`/`test`, turbo tasks and root scripts. Verified `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, `pnpm test`, `pnpm build` — all pass (Node 24 locally; engines pin 22). Handoff: batch M0-02…M0-08 paused at M0-02 commit 1.
- 2026-12-01 — Remaining batch plan (exactly 8 commits per WP, bottom-up): **M0-02** theme tokens · Tabler registry+`<Icon>` · iconify Tailwind4 plugin+set · shadcn Button · Next 16+React 19 · Tailwind 4 CSS-first · web shadcn+registry icons · self-host Inter. **M0-03** enum tuples · `limits.ts` §13 · error codes · routes/flags/notification types · icon names · schema domain restructure · auth+users schemas · realtime catalog. **M0-04** `createDb`+enums · identity/auth tables · focus/monitoring tables · productivity tables · calendar+`btree_gist` · notifications/presets/storage/AI tables · initial migration · idempotent seeds. **M0-05** move under `src`+aliases · env+Clock · `AppException`/filter/catalog · nestjs-zod+`@ApiErrors` · pino/helmet/cookies/CORS/throttler · Redis/BullMQ/Socket.IO · health+openapi · Vitest+SWC unit/e2e. **M0-06** openapi script · sdk script · Android icon generator · SDK client+refresh · generate OpenAPI · generate TS types · Kotlin SDK · wire scripts+drift. **M0-07** next-intl locales · proxy CSP · providers · api-client+env · shell+localized landing · rename features to domain keys · PWA manifest+SW · Vitest jsdom+Playwright `no-external-requests`. **M0-08** compose (postgres/test DB/redis/mailpit) · `.env.example` · gitignore+hygiene · CI lint/typecheck/format/docs/drift · CI tests with services · CI build+commit lint · README · docs state+changelog.
- 2026-11-30 — Added `.agents/` (Antigravity-compatible agent config): 22 skills (18 migrated from `.opencode/skills/` + 4 slash entry points), 3 agents, a condensed rule pack, and `MIGRATION.md`. `.opencode/` is kept as the legacy mirror; `pnpm docs:check` now also scans `.agents/`. No application code changes.
- 2026-11-30 — Added DEVELOPER_GUIDELINES.md, documentation standard, change-request and spike processes, `pnpm docs:check`, and the OpenCode agent system (`.opencode/`: 18 skills, 14 `/fk-*` commands, 3 agents, guardrail permissions). No application code changes.
- 2026-11-30 — Product docs updated (vision, scope, journeys, success metrics: individual focus + motivation). Added calendar & time planning (P1), session task selection/panel (P1), AI planner for large tasks (P3, replaces assessments/weekly plans), offline icons ADR 0019, and AGENTS.md. Roadmap renumbered (M0–M13). No code changes.
- 2026-11-30 — Documentation set completed for Phases 1–5; feature specs restructured to match product scope (projects/teams removed). No code changes.
