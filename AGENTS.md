# AGENTS.md — Fokuslah!

> Operating instructions for every AI coding agent (and human contributor) in this repository.
> **Project:** Fokuslah! · **Team:** Stuck Queue Valley · **Repo:** Turborepo + pnpm monorepo.
> Keywords **MUST / MUST NOT / SHOULD / MAY** are normative.
> Humans: see [`DEVELOPER_GUIDELINES.md`](DEVELOPER_GUIDELINES.md) for how to drive agents. Agents: task procedures are OpenCode skills (§5.1).

---

## 0. Top Rules (never break these)

1. **Read before you write.** Read `docs/PROJECT_STATE.md`, the relevant feature spec, and the rules it references before changing code. Never invent requirements, rules, or APIs.
2. **Docs beat code.** The current code is an unverified scaffold. Specs in `docs/` are authoritative; code that disagrees with them is wrong (report it, don't copy it).
3. **Stay in phase.** Implement only the work package (WP) you were given, or the first eligible incomplete one in the delivery order in `docs/ROADMAP.md`. Never build features of a later phase early.
4. **One source of truth.** Shapes live in `@fokuslah/schemas` (Zod), enums/limits/error codes in `@fokuslah/shared`, tables in `@fokuslah/db`, business rules in `docs/business/feature-rules.md`. Never duplicate them.
5. **Generated means generated.** Never hand-edit `packages/contracts/openapi.json`, `packages/sdk/typescript/src/generated/**`, `packages/shared/src/constants/limits.generated.json`, Kotlin SDK sources, or `ic_tabler_*.xml`. Change the source, run the generator.
6. **Authorization on the server, scoped by owner.** Every query on user data filters by `userId` in the repository; other users' resources return 404.
7. **Privacy is product-critical.** Camera frames never leave the device; screen frames are never stored or logged; clients make **no third-party requests** (PRV-01…09 in `docs/standards/security.md`).
8. **Approved stack only.** Use only dependencies listed in `docs/architecture/overview.md` §8. Anything else needs approval.
9. **Small commits.** Commit each smallest coherent unit separately (§9). Never push.
10. **Verify for real.** Run the checks. Never claim a check passed unless you ran it and it passed.
11. **Ask, don't guess,** when a decision affects behavior, security, data, or architecture and the docs don't answer it (§8).
12. **Leave the trail.** Update `docs/PROJECT_STATE.md` (WP status, Active Work, status log) and `docs/CHANGELOG.md` when a WP's status or user-visible behavior changes. Finished history belongs in `docs/COMPLETED_TASKS.md`, never deleted.
13. **Requirements change through CRs.** Behavior described in `docs/product`, `docs/business`, or `docs/features` changes only via an approved change request (`docs/change-requests/`). Implementation never silently diverges from the docs.

---

## 1. Project Snapshot

Fokuslah! is a focus accountability platform for **individual** students and professionals: Pomodoro focus sessions tied to tasks, on-device attention monitoring, AI screen-relevance checks, a calendar for planning focus time, analytics on _real_ productive time, website blocking and an Android companion for hand detection and app blocking (P1), Android app profiles, pickup and status-widget extras (P2), an AI planner for large tasks (P3), and motivating social features — rooms, leaderboards, achievements (P4). There are **no teams or workspaces**.

- Current phase / milestone / WP status: [`docs/PROJECT_STATE.md`](docs/PROJECT_STATE.md)
- Delivery order: [`docs/ROADMAP.md`](docs/ROADMAP.md)
- Vocabulary (use these exact terms): [`docs/business/glossary.md`](docs/business/glossary.md)

---

## 2. Documentation Map

### 2.1 Precedence (when documents disagree)

| #   | Source                                                                                      | Decides                                                         |
| --- | ------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| 1   | The user's explicit instruction for the current task                                        | Task scope (cannot override security rules or §8.2 approvals)   |
| 2   | `docs/product/scope.md`                                                                     | Whether something is in the product at all (and in which phase) |
| 3   | `docs/business/*` (feature-rules, domain-model, permissions, user-lifecycle, notifications) | Behavior, invariants, calculations, limits                      |
| 4   | `docs/features/*`                                                                           | Functional requirements, API surface, UI, acceptance criteria   |
| 5   | `docs/adr/*`                                                                                | Technology and architectural decisions                          |
| 6   | `docs/architecture/*`                                                                       | Structure, integration patterns                                 |
| 7   | `docs/standards/*`                                                                          | How code is written and tested                                  |
| 8   | `docs/product/*` (other)                                                                    | Intent; fills gaps, never overrides 3–7                         |
| 9   | Existing code                                                                               | Nothing — never treated as proof of correctness                 |

If two sources at the **same** level conflict, or a higher one is silent on something that matters, stop and ask (§8.3). Report every conflict you notice, even if it did not block you.

### 2.2 What to read for a task

Always: `PROJECT_STATE.md`, the WP row in `ROADMAP.md`, `glossary.md`. Then:

| Task area                                     | Read                                                                                                                                                        |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Auth / accounts                               | `features/auth.md`, `features/users.md`, `business/user-lifecycle.md`, `business/permissions.md`, `architecture/auth.md`, ADR 0006, `standards/security.md` |
| Focus sessions                                | `features/focus-sessions.md`, `feature-rules.md` §2–3, `domain-model.md` §3, `architecture/realtime.md`                                                     |
| Attention monitoring                          | `features/attention-monitoring.md`, `feature-rules.md` §4, `architecture/monitoring.md`, ADRs 0010/0022, `architecture/android.md`, security PRV-*          |
| Screen monitoring / AI                        | `features/screen-monitoring.md`, `feature-rules.md` §5 & §10, `architecture/ai.md`, ADR 0011                                                                |
| Tasks, habits, hydration, ambience            | `features/productivity-tools.md`, `feature-rules.md` §7                                                                                                     |
| Calendar                                      | `features/calendar.md`, `feature-rules.md` §7a, `domain-model.md` §5                                                                                        |
| Planner (large tasks)                         | `features/planner.md`, `feature-rules.md` §7b & §10, `architecture/ai.md`, `architecture/storage.md`                                                        |
| Analytics / dashboard                         | `features/analytics.md`, `feature-rules.md` §2 & §6                                                                                                         |
| Notifications                                 | `features/notifications.md`, `business/notifications.md`, ADR 0016                                                                                          |
| Pairing / devices                             | `features/device-pairing.md`, `feature-rules.md` §9                                                                                                         |
| Enforcement (web and Android P1; P2 profiles) | `features/enforcement.md`, `feature-rules.md` §8, `architecture/extension.md`, `architecture/android.md`                                                    |
| Social (P4)                                   | `features/social.md`, `feature-rules.md` §11, ADR 0015                                                                                                      |
| Android                                       | `features/android-app.md`, `architecture/android.md`, ADRs 0013/0022                                                                                        |
| Admin                                         | `features/admin.md`                                                                                                                                         |
| API / OpenAPI change                          | `architecture/api.md`, `standards/openapi.md`, `standards/backend.md`, ADRs 0002/0007/0008                                                                  |
| Database change                               | `architecture/database.md`, `standards/database.md`, ADR 0003                                                                                               |
| Web UI                                        | `architecture/frontend.md`, `standards/frontend.md`, ADRs 0018/0019                                                                                         |
| Infra / CI / deploy                           | `architecture/deployment.md`, `architecture/observability.md`, ADR 0017                                                                                     |
| Any test work                                 | `standards/testing.md`                                                                                                                                      |
| Documentation / requirement change            | `standards/documentation.md`, `change-requests/README.md`, `features/README.md` (spec template)                                                             |
| Investigation / spike                         | `spikes/README.md`, the WP that asked for it                                                                                                                |

---

## 3. Repository Map

| Path                      | Package                                                         | Owns                                                                                                                                    |
| ------------------------- | --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web`                | `@fokuslah/web`                                                 | Next.js 16 app + PWA; session host (timer, MediaPipe face/gaze monitoring, screen capture)                                              |
| `apps/api`                | `@fokuslah/api`                                                 | NestJS API: all business logic, REST, Socket.IO, BullMQ jobs, AI, file storage                                                          |
| `apps/extension`          | `@fokuslah/extension`                                           | WXT browser extension (Chrome/Firefox): website blocking, tab signals (P1)                                                              |
| `apps/android`            | Gradle `:app`                                                   | Kotlin/Compose app: P1 companion (hand camera, enforcement) + P2 extras, P5 full app                                                    |
| `packages/shared`         | `@fokuslah/shared`                                              | Enum tuples, limits, error codes, routes, feature flags, icon names, **pure domain functions** (`src/domain/`) — no framework imports   |
| `packages/schemas`        | `@fokuslah/schemas`                                             | Every Zod schema (requests, responses, realtime payloads, JSON columns)                                                                 |
| `packages/db`             | `@fokuslah/db`                                                  | Drizzle schema, migrations, seeds, `createDb()`                                                                                         |
| `packages/contracts`      | `@fokuslah/contracts`                                           | Generated `openapi.json`; realtime event catalog                                                                                        |
| `packages/sdk/typescript` | `@fokuslah/sdk`                                                 | Generated types + `createApiClient()`                                                                                                   |
| `packages/sdk/kotlin`     | Gradle build                                                    | Generated Kotlin SDK                                                                                                                    |
| `packages/ui`             | `@fokuslah/ui`                                                  | shadcn/ui primitives, shared components, theme CSS, icon registry + `<Icon>`                                                            |
| `packages/config/*`       | `@fokuslah/{eslint,prettier,typescript,tailwind,vitest}-config` | Tooling presets                                                                                                                         |
| `scripts/`                | —                                                               | Codegen/seed/bootstrap entry points                                                                                                     |
| `tools/`                  | —                                                               | Codegen helpers (e.g. Android icons), CI helpers                                                                                        |
| `deploy/`                 | —                                                               | Production compose, Caddyfile, runbook                                                                                                  |
| `docs/`                   | —                                                               | Everything in §2 (plus `change-requests/`, `spikes/`)                                                                                   |
| `.agents/`                | —                                                               | Agent config (canonical): skills, specialized agents, rule pack — see [README](.agents/README.md) and [MIGRATION](.agents/MIGRATION.md) |
| `.opencode/`              | —                                                               | Legacy OpenCode config (guardrail permissions, `/fk-*` commands); mirrors `.agents/` until removed                                      |

**Domain keys** (kebab-case) name the same feature everywhere: `apps/api/src/modules/<key>`, `packages/schemas/src/<key>`, `apps/web/features/<key>`. List and mapping: [`docs/features/README.md`](docs/features/README.md).

**Dependency direction:** `shared ← schemas ← contracts ← sdk`; `shared ← db`; apps consume packages; packages never import apps; `ui` imports no data packages. Cycles are forbidden.

**Import aliases:** API `@/common/*`, `@/infrastructure/*`, `@/modules/*`; web `@/*` → `apps/web/*`; workspace packages by package name only (never deep relative paths into another package).

---

## 4. Commands

Root scripts are created in WP M0-01. Before that, inspect `package.json` files and do not assume a script exists.

| Purpose                                                   | Command                                                                                                                                                |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Install                                                   | `pnpm install` (never another package manager; never delete the lockfile)                                                                              |
| Local infra (Postgres, Redis, Mailpit)                    | `docker compose up -d`                                                                                                                                 |
| Dev servers                                               | `pnpm dev` (web :3000, api :4000)                                                                                                                      |
| Build                                                     | `pnpm build`                                                                                                                                           |
| Lint / typecheck / format                                 | `pnpm lint` · `pnpm typecheck` · `pnpm format:check` (fix: `pnpm format`)                                                                              |
| Scoped checks                                             | `pnpm --filter <package> lint` · `… typecheck` · `… test`                                                                                              |
| Unit tests                                                | `pnpm test` · coverage `pnpm test:coverage`                                                                                                            |
| API e2e                                                   | `pnpm db:migrate:test && pnpm test:e2e:api`                                                                                                            |
| Web / extension e2e                                       | `pnpm test:e2e:web` · `pnpm test:e2e:extension`                                                                                                        |
| DB                                                        | `pnpm db:generate --name <snake_case>` · `pnpm db:migrate` · `pnpm db:seed` · `pnpm db:seed-demo <email> <password> <display-name>` · `pnpm db:studio` |
| Codegen                                                   | `pnpm generate` (OpenAPI + TS SDK) · `pnpm generate:icons` (Android drawables)                                                                         |
| i18n completeness                                         | `pnpm i18n:check`                                                                                                                                      |
| Docs consistency (links, IDs, ADR refs, deprecated terms) | `pnpm docs:check` (available now; run before every docs commit)                                                                                        |
| Android                                                   | `cd apps/android && ./gradlew :app:testDebugUnitTest` · `:app:assembleDebug` · `:app:lint` · `:app:connectedDebugAndroidTest` (emulator)               |

Destructive commands (`docker compose down -v`, dropping databases, `git reset --hard`, `git clean -fd`) require approval.

---

## 5. Workflows & Recipes

### 5.1 Task workflows (skills in `.agents/skills/` — load the matching skill before starting)

| Task                                        | Skill                                                                                                                            | Human entry command                          |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| Start/orient a session                      | `fokuslah-orient`                                                                                                                | `/fk-start`                                  |
| Implement a WP / specified feature          | `fokuslah-implement-wp`                                                                                                          | `/fk-implement <WP>` (plan only: `/fk-plan`) |
| New or changed requirement → change request | `fokuslah-requirement-change`                                                                                                    | `/fk-change`                                 |
| Apply an approved CR to docs                | `fokuslah-apply-change`                                                                                                          | `/fk-apply <CR>`                             |
| Technical decision                          | `fokuslah-adr`                                                                                                                   | `/fk-adr`                                    |
| Bug fix                                     | `fokuslah-bugfix`                                                                                                                | `/fk-fix`                                    |
| Review changes                              | `fokuslah-review` (subagent `fokuslah-reviewer`)                                                                                 | `/fk-review`                                 |
| Docs consistency audit                      | `fokuslah-docs-audit` (subagent `fokuslah-docs-auditor`)                                                                         | `/fk-audit-docs`                             |
| Spike                                       | `fokuslah-spike`                                                                                                                 | `/fk-spike`                                  |
| Status / reconcile state                    | `fokuslah-status`                                                                                                                | `/fk-status`                                 |
| Pause / resume                              | `fokuslah-handoff` / `fokuslah-orient`                                                                                           | `/fk-handoff` / `/fk-resume`                 |
| Release preparation                         | `fokuslah-release-prep`                                                                                                          | `/fk-release`                                |
| Every commit                                | `fokuslah-commit`                                                                                                                | —                                            |
| Layer specifics                             | `fokuslah-api-change`, `fokuslah-db-migration`, `fokuslah-web-feature`, `fokuslah-extension-feature`, `fokuslah-android-feature` | —                                            |

If the user's request matches a row, load that skill even if the user did not use the command. Skills refine this file; they never relax it.

Antigravity users reach the same procedures through `/fokuslah-*` skills (`/fokuslah-start`, `/fokuslah-implement`, `/fokuslah-review`, …); the `/fk-*` names belong to the legacy `.opencode/` commands. Mapping: [`.agents/MIGRATION.md`](.agents/MIGRATION.md).

### 5.2 Recipes (details in the linked standards)

| I need to…                          | Steps                                                                                                                                      |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Add an API endpoint                 | `standards/backend.md` §6: spec → schema → error codes → DTO → repository → service → controller → tests → `pnpm generate`                 |
| Add/change a table                  | `standards/database.md`: schema file → `pnpm db:generate --name …` → review SQL → `pnpm db:migrate` → tests. Never edit merged migrations. |
| Add a web screen                    | `standards/frontend.md` §12: SDK hooks → components → route → i18n keys (3 locales) → states → tests                                       |
| Add a realtime event                | `architecture/realtime.md` §5: schema → register in `events.ts` → doc rows → `pnpm generate` → tests                                       |
| Add a business constant             | Add to `packages/shared/src/constants/limits.ts` **and** the table in `feature-rules.md` §13                                               |
| Add an icon                         | One entry in `packages/ui/src/icons/registry.ts`; use `<Icon name>`; Android use → `pnpm generate:icons`                                   |
| Add a notification type             | `business/notifications.md` catalog row → `notification-types.ts` → templates (3 locales) → defaults                                       |
| Add a dependency                    | Only if listed in `architecture/overview.md` §8; otherwise ask (`fokuslah-adr`)                                                            |
| Change a requirement / rule / limit | `fokuslah-requirement-change` → user approval → `fokuslah-apply-change`                                                                    |

---

## 6. Hard Constraints

### 6.1 Contracts & types

- Zod schemas only in `@fokuslah/schemas`; NestJS DTOs via `createZodDto`; no `class-validator`, no hand-written `@ApiProperty`.
- Frontend calls the API only through `@fokuslah/sdk`; Android only through the generated Kotlin SDK.
- No `any`, no non-null `!` outside tests, no `@ts-ignore`, no TS `enum` (use `as const` tuples).
- Error responses use codes from `error-codes.ts`; clients branch on `error.code`.

### 6.2 Business logic

- Rules live in `docs/business/feature-rules.md` (IDs like `BR-SES-03`). Shared calculations (session metrics, session machine, enforcement state, streaks, period math) are implemented once in `packages/shared/src/domain/` and reused; scheduling (calendar/planner) lives in `apps/api/src/modules/calendar/scheduling/` as pure functions.
- Use the injected `Clock`; never `Date.now()` in API services.
- Thresholds come from `limits.ts`; never hard-code them.

### 6.3 Database

- Drizzle only, `casing: 'snake_case'`, explicit `onDelete`, FK indexes, constraints for invariants.
- Never delete/rewrite merged migrations; destructive schema changes need approval and an expand/contract plan.

### 6.4 Security & privacy

- Default-deny guards; `@Public()` only where the spec says Public.
- Never log secrets, tokens, passwords, images, document text, or request bodies; follow the redaction list.
- No secrets in code or commits; env read only via validated config.
- PRV-01…09 (`standards/security.md` §5) are absolute: no camera data off-device, no stored screen frames, no third-party client requests (icons, fonts, CDNs, analytics).

### 6.5 Frontend

- Server Components by default; authenticated data fetched client-side via TanStack Query hooks; Zustand only for stores listed in `architecture/frontend.md` §6.
- No literal UI strings (next-intl keys in `en`, `ms`, `zh-CN`); accessibility WCAG 2.1 AA; loading/empty/error states required.
- Icons only via `<Icon name>`; fonts self-hosted; forbidden imports per ADR 0019.

### 6.6 Phases & flags

- Endpoints/UI of unreleased phases stay behind feature flags (`BR-GEN-06`). Do not enable flags.

---

## 7. Workflow (every task)

1. **Discover** — `git status` (never touch unrelated changes), check `PROJECT_STATE.md` Active Work for this item, read §2.2 docs, inspect existing code/tests/scripts for the area. Create the work branch (§9.3) if you are on the trunk.
2. **Understand** — list the rules (BR/FR/AC IDs) that apply and the definition of done for this WP. If anything material is unclear, ask now (§8.3).
3. **Plan** — for non-trivial work, write a short ordered plan of **commits** (bottom-up: shared → schemas → db → api → generate → clients → docs). Share it in your first message when the task is larger than a few commits.
4. **Implement** — one plan step at a time; after each step run scoped checks and commit (§9).
5. **Verify** — run the full relevant suite (lint, typecheck, unit, e2e for touched areas, generators + drift check, `pnpm docs:check` if docs changed, Android build if Kotlin/SDK touched). Fix failures; never weaken tests to pass.
6. **Review** — read your full diff (`git log -p` for your commits); for WPs, also launch the `fokuslah-reviewer` subagent and fix BLOCKER/MAJOR findings.
7. **Report** — §11 template. If the work is unfinished, run the `fokuslah-handoff` skill instead of leaving loose ends.

Depth scales with the task, but no step is skipped.

---

## 8. Autonomy & Approval

### 8.1 You MAY, without asking

Create/modify code and tests within the WP; refactor locally inside touched files when needed for the change; fix small defects you find in code you touch (mention them); add translations; run generators; create work branches; update `PROJECT_STATE.md`/`CHANGELOG.md`; fix broken links, typos, or wording in docs that does not change behavior; draft change requests and ADRs (status `PROPOSED`).

### 8.2 You MUST get explicit approval before

- Adding a dependency not in the approved list, or upgrading a **major** version.
- Changing an ADR decision, the tech stack, architecture boundaries, or auth/authorization strategy.
- Breaking API changes (removing/renaming endpoints, fields, `operationId`s, enum values, error codes).
- Destructive database operations, rewriting migrations, deleting user data.
- Changing business rules, product behavior, limits, or privacy rules in `docs/business` / `docs/features` / `docs/product` (approval = the user approves the change request; then apply it with `fokuslah-apply-change`).
- Enabling feature flags, touching production, deploying, publishing, pushing, tagging.
- Deleting tests or lowering coverage thresholds.
- Creating the repository's first commit (the repo currently has no commits).

### 8.3 How to ask

Check docs, ADRs, and code first. Then ask one concise message: what is ambiguous, why it matters, the options with your recommendation, and what you will do meanwhile (continue with unaffected steps).

---

## 9. Git & Commits

Follow [`docs/standards/commit-conventions.md`](docs/standards/commit-conventions.md) (`<type>(<scope>): <subject>`, scopes = workspace names and `guidelines`).

### 9.1 Commit granularity — very small commits (mandatory)

A commit contains **one smallest coherent unit of change**. Examples of one commit each:

- one Zod schema (+ its export) · one DTO · one error code · one constant
- one table **with** its generated migration · one seed
- one repository method + its unit test · one service method + its unit test
- one controller endpoint (+ e2e test for it)
- regenerated artifacts only (`chore(contracts): regenerate openapi and sdk types`)
- one React component · one hook · one route page · i18n keys for one screen
- one doc update (`docs(docs): …`) · the `PROJECT_STATE.md` status update for the WP

Rules:

1. **Bottom-up order** so every commit compiles: shared → schemas → db → api → generated → web/extension/android → docs.
2. Before each commit run `pnpm --filter <affected> lint` and `… typecheck` (and the unit tests for the touched code). Do not commit red code.
3. **Never mix** in one commit: feature + refactor, logic + formatting, generated + hand-written, several unrelated workspaces. Use comma scopes only for inseparable cross-workspace changes.
4. Aim for under ~150 changed lines (excluding generated files, lockfile, migration SQL). If a unit is bigger, split it.
5. Tests go in the same commit as the unit they test (or the immediately next commit if large).
6. Add a trailer with the work item: `Refs: M2-03` (or `Refs: CR-0004`, `Refs: ADR 0020`, `Refs: #<issue>`).
7. Never commit `.env*` (except examples), `fokuslah-data/`, build outputs, or secrets.
8. Never push, force-push, rebase shared history, or amend commits you did not just create.

### 9.2 Example sequence (adding "pause focus session")

```text
feat(shared): add session pause transition to session machine
feat(schemas): add focus session state schema
feat(api): add pause method to focus sessions repository
feat(api): add pause command to focus sessions service
feat(api): add POST /focus-sessions/:id/pause endpoint
chore(contracts,sdk): regenerate openapi and sdk types
feat(web): add usePauseFocusSession mutation hook
feat(web): add pause button to active session controls
feat(web): add pause button translations
docs(docs): mark M2-03 progress in project state
```

### 9.3 Branches

- Trunk is `main` (fall back to `master` while the repository is being set up).
- One branch per work item, created from an up-to-date trunk: `feat/<wp-id>-<slug>` (e.g. `feat/m2-03-focus-sessions-api`), `fix/<slug>`, `docs/cr-<nnnn>-<slug>`, `chore/<slug>`, `spike/<slug>` (never merged).
- Humans push, open PRs, and merge (no squash, to keep the small commits). Agents never push.

---

## 10. Documentation Maintenance

- Follow [`docs/standards/documentation.md`](docs/standards/documentation.md): document ownership, stable IDs (never renumber; deprecate instead), writing rules, edit order, and the propagation checklist.
- Behavior change ⇒ change request first (`fokuslah-requirement-change`), then docs (`fokuslah-apply-change`), then code. Keep responsibilities separate: rules in `business/`, requirements in `features/`, structure in `architecture/`, conventions in `standards/`.
- Active or paused work ⇒ `PROJECT_STATE.md` → Active Work (one row per item, exact next step).
- The `PROJECT_STATE.md` status log keeps at most 20 entries; move older entries unchanged to `COMPLETED_TASKS.md` (newest first, append-only history).
- Run `pnpm docs:check` before every documentation commit.
- New terms ⇒ `glossary.md`. New constants ⇒ `feature-rules.md` §13. New env vars ⇒ `.env.example` + `architecture/deployment.md` §4. New events ⇒ `architecture/realtime.md` §5.
- WP status ⇒ `PROJECT_STATE.md` (with evidence). User-visible change ⇒ `CHANGELOG.md` `[Unreleased]`.
- Never mark something done without passing checks.

---

## 11. Definition of Done & Report

A WP/task is done only when every applicable item holds:

- [ ] All referenced acceptance criteria (`AC-…`) are covered by passing automated tests (or marked manual in the spec and executed).
- [ ] Lint, typecheck, format, unit, relevant e2e, and generator drift checks pass; Android builds if touched.
- [ ] Ownership/authorization and privacy rules verified (cross-user 404 tests exist).
- [ ] No duplicated schemas/types/constants; no forbidden imports; no hard-coded strings or thresholds.
- [ ] Migrations, seeds, generated artifacts, translations, and docs updated.
- [ ] Commits are small and conventional; diff reviewed; nothing unrelated changed.
- [ ] `PROJECT_STATE.md` (status + Active Work cleared) and `CHANGELOG.md` updated.
- [ ] Reviewer subagent run for WPs; BLOCKER/MAJOR findings fixed.

**Report template** (end of every task):

```markdown
**Summary:** what changed (1–3 sentences) — WP id
**Branch / commits:** branch name; list of commit subjects
**Rules/ACs covered:** BR-…, AC-… (with AC → test mapping for WPs)
**Review:** reviewer verdict and resolved findings
**Verification:** each command run → result (pass/fail, counts)
**Decisions:** notable choices and why
**Not done / limitations:** skipped checks (why), open questions, doc conflicts found
```

Never report an unexecuted check as passed; report incomplete work as incomplete.

---

## 12. Priorities

Correctness › security & privacy › domain integrity › contract consistency › architectural consistency › maintainability › speed. Make it work **within the system**, in small verified steps.
