# Testing Standards

> Keywords MUST / MUST NOT / SHOULD are normative. Every feature spec lists acceptance criteria (`AC-…`) — each MUST be covered by at least one automated test unless the spec marks it manual.

## 1. Test Types & Tools

| Type                  | Tool                                                      | Location                                                                          | File pattern              | Runs against                                                                     |
| --------------------- | --------------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------- | -------------------------------------------------------------------------------- |
| Unit (TS)             | Vitest                                                    | colocated next to source (`*.test.ts(x)`); API services in `modules/<key>/tests/` | `*.test.ts`, `*.test.tsx` | Pure code, mocks allowed for collaborators                                       |
| API e2e / integration | Vitest + Supertest                                        | `apps/api/tests/`                                                                 | `<domain-key>.e2e.ts`     | Real Nest app + Postgres (`fokuslah_test`) + Redis + Mailpit; `AI_PROVIDER=mock` |
| Web e2e               | Playwright                                                | `apps/web/tests/e2e/`                                                             | `<feature>.spec.ts`       | Built web + running API + infra                                                  |
| Extension e2e         | Playwright (Chromium persistent context)                  | `apps/extension/tests/e2e/`                                                       | `*.spec.ts`               | Built extension + API                                                            |
| Android unit          | JUnit + Turbine + MockWebServer                           | `apps/android/app/src/test/`                                                      | `*Test.kt`                | JVM                                                                              |
| Android instrumented  | AndroidTest (AndroidX Test, Compose UI test, UiAutomator) | `apps/android/app/src/androidTest/`                                               | `*Test.kt`                | Emulator                                                                         |
| Manual checklists     | Markdown                                                  | `apps/*/tests/manual/`                                                            | `*-checklist.md`          | Real devices/browsers (MediaPipe accuracy, Firefox extension)                    |

## 2. Commands

| Command (repo root)                                           | What                                                                                          |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `pnpm test`                                                   | All Vitest unit tests (Turborepo `test` task)                                                 |
| `pnpm --filter <pkg> test`                                    | Unit tests of one package                                                                     |
| `pnpm test:e2e:api`                                           | API e2e (requires `docker compose up -d`, including `redis-test`, and `pnpm db:migrate:test`) |
| `pnpm test:e2e:web`                                           | Playwright web (starts API + web via Playwright `webServer`)                                  |
| `pnpm test:e2e:extension`                                     | Playwright extension                                                                          |
| `pnpm test:coverage`                                          | Unit tests with coverage report                                                               |
| `cd apps/android && ./gradlew :app:testDebugUnitTest`         | Android unit                                                                                  |
| `cd apps/android && ./gradlew :app:connectedDebugAndroidTest` | Android instrumented (emulator required)                                                      |

## 3. Vitest Configuration

- Shared presets in `packages/config/vitest`: `node` (packages, api), `jsdom` (web components), plus `api` preset adding `unplugin-swc` (required for NestJS decorator metadata).
- API unit and e2e are separate Vitest projects (`vitest.config.ts` / `vitest.e2e.config.ts`); e2e runs files sequentially (`fileParallelism: false`) against the shared test DB.
- Global setup for e2e: API migrates `fokuslah_test`, flushes Redis DB 15 on the disposable `redis-test` container (`REDIS_URL_TEST`), and creates a temp storage dir. Web Playwright runs `tests/e2e/global-setup.ts`, which validates `REDIS_URL_TEST` and flushes the same database so rate-limit and socket state never leak between runs.

## 4. Determinism

- Time: inject the `Clock` provider; tests use `FakeClock` (`setNow`, `advance`). In frontend unit tests use `vi.useFakeTimers()`. Never `sleep` in tests; poll with Playwright `expect.poll`/auto-waiting.
- Randomness: inject id/token generators where assertions depend on them.
- External services: AI (`mock` provider), web-push (`WebPushSender` replaced with an in-memory fake), FCM (fake), SMTP (Mailpit, assert via its HTTP API), LiveKit (token generation only; no media in CI).
- Monitoring: web e2e uses the scripted `SignalSource` (`NEXT_PUBLIC_MONITORING_TEST_SOURCE=1`) — never real camera inference.
- Short timers in e2e: `E2E_SHORT_TIMERS=1` lowers minimum focus/break durations to 1 minute; the API rejects this flag when `NODE_ENV=production`.

## 5. What to Test

| Layer                               | MUST test                                                                                                                                                                                                |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@fokuslah/shared` domain functions | Every BR rule they implement, including vectors V1–V8 (BR-PRD), boundary values, timezone edge cases (DST zones e.g. `Europe/Berlin`, `America/New_York`, plus `Asia/Kuala_Lumpur`)                      |
| `@fokuslah/schemas`                 | Non-trivial refinements (password policy, domain normalization, YouTube parsing)                                                                                                                         |
| API services                        | Business rules, error codes, side-effect events emitted                                                                                                                                                  |
| API e2e per endpoint                | Success; validation failure (400); unauthenticated (401); another user's resource (404); each domain error code listed in the spec; status-gate behavior where relevant                                  |
| Web                                 | Engines (violation, screen), stores with logic, hooks with logic; Playwright for each feature's primary flow + accessibility scan on key pages                                                           |
| Extension                           | DNR rule builder, message validation; e2e blocking flow                                                                                                                                                  |
| Android                             | Hand engine (ported prototype cases + shared-constants check), allowed-set logic, metrics port vectors, repositories, ViewModels; instrumented: Companion Offer prompt, calibration wizard, block screen |

Mandatory cross-cutting tests:

- `apps/web/tests/e2e/no-external-requests.spec.ts`: walks landing, login, dashboard, calendar week view, active session (scripted monitoring), analytics, and settings; records every request via `page.on('request')` and fails on any origin outside the allowlist (PRV-09).
- `packages/ui` unit test: every key in `packages/shared/src/constants/icons.ts` exists in the icon registry; every registry value matches `^icon-\[tabler--[a-z0-9-]+\]$`.
- CI drift check for generated Android icons (`pnpm generate:icons && git diff --exit-code apps/android/app/src/main/res/drawable`).

Test names reference rule or AC IDs when they verify one: `it('AC-SES-07 ends as ABORTED below 50% completion', …)`.

At the P1 M4/M7 joint gate, test web capture with a synthetic display and mock AI, Chromium extension lifecycle/blocking, and Firefox permission denial/recovery. Cover FR-SCR-10/11, false-to-true browser readiness, duplicate last-socket loss, stale results and no Android exposure. Use a fake clock, synthetic display, mock worker/provider and secret canaries to exercise AC-SCR-12…15 and AC-ENF-11. Test visible/hidden operation, deadline collisions, denied/revoked permission, rapid navigation, private-window uncertainty, disconnect during pending confirmation, and stale results. Verify no sampling or upload on suppressed pages, no unauthorized context at any sink, no third-party worker requests even on cold start/missing files, and DNR/Android isolation. Disable screenshots, video and frame-bearing traces for capture tests. Shared enforcement calculation vectors include Android rules; they do not release the Android client.

At the P1 M3 + M8 joint gate, run the Android hand engine JVM suite (AC-AND-08), the Companion Offer flow against a real API with one web and two Android test clients (AC-DEV-08/09, AC-AND-09), and the manual physical-device companion checklist (fps, temperature, battery over 50 minutes, AC-AND-10) on at least two Android phones; record the results in SPIKE-0002.

### Phase 2 Android companion evidence

| Layer                          | Required evidence before release                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Unit / fake clock              | Compare one camera-only episode with pickup-first and camera-first overlaps, including promotion of an open event. Test 9 s vs 10 s, allowed/unknown foreground app, locked screen, breaks/manual/technical pause, recovery during auto-pause, duplicate/reordered inputs and loss. Confirm one logical ID, alert and auto-pause; preserve union time, onset and independent episodes.                                                                                         |
| DB, SDK and API                | Backfill flat rules without loss; old full-list writes change default only. Test owner 404, preset/scratch, unique fallback/category mapping and concurrent attempts at 11 profiles or 301 rules. Bound-device authorization rejects the wrong installation, session, owner, revoked or stale binding. With only the P1 browser flag on, Android endpoints, pickup and web profile UI remain unavailable; existing browser behavior still passes.                              |
| Android instrumented / UI      | Test independent app and notification switches, system-critical/CALL/ALARM exemptions, global-off/daily-only, sender update/withdrawal and no cancellation/repost or summary. Compare with/without widget/tile, add/remove one at a time, no goal, signed out, offline, expired and paused timer. Denied/revoked Usage Access leaves the manual picker and basic companion intact.                                                                                             |
| Privacy                        | Separate PRV-05 sign-offs for local usage and pickup. Start with synthetic fixtures; inspect traffic, persistence/backup, analytics, crash/log and push sinks for notification content/keys, rankings, per-app times, raw sensors or foreground history. The host may persist only the ordinary confirmed violation, not relay inputs. Never use real personal records as fixtures.                                                                                            |
| Physical stock + non-stock OEM | Exercise lock extension, normal/early end, overrides and expiry; measure original OS redelivery lag from loss of focus lock, first-alert behavior, and sender withdrawal. Test screen off, Doze, OEM power saving, reboot, process death, revoked grants and lost connectivity. Record model, OS, observed maximum lag, missed transitions, false positives, power and supported envelope; emulator success is not a substitute. Never turn missing evidence into a violation. |

### Phase 3 joint release evidence

- **Timetable (AC-CAL-12…14):** use synthetic university and Google-style files with DST, cross-midnight, all-day exclusive ends, holidays, moved/cancelled instances and duplicate IDs. Check exact rendered rows and busy minutes, explicit skipping, zero preview writes/jobs/events and no external fetches. Race changed inputs and concurrent confirmations: no partial writes, foreign resources, duplicate targets or moves of protected work.
- **Extraction (AC-PLN-14/15):** native-text, mixed, scanned PDF and printed PNG/JPEG fixtures must reach the mock planning model as bounded text in page order, once per page. Check spoofed type, over-limit pixels/pages, unreadable print, pending/timeout, cancellation and deletion races. Inspect temp storage, backups, queue payloads, logs, traces and provider requests for canaries; no plaintext files or raw media outside the authorized storage/extraction path. Record recognition quality and resource measurements before accepting a runtime.
- **Milestones (AC-PLN-16…18, AC-CAL-15):** compare pure preview/schedule/rebalance with the same clock/inputs, verify Friday stage vs competing Monday project, undated predecessors, legacy projects, protected blocks, per-stage overload and stable retries. End-to-end: AI proposals stay nonbinding before acceptance, dated markers in all three views consume no time, and task/session panels use the same task IDs. With the P3 flag off, the MVP calendar works and all three new surfaces stay inaccessible.

## 6. Coverage

| Scope                                  | Minimum (lines / branches) |
| -------------------------------------- | -------------------------- |
| `packages/shared/src/domain/**`        | 95% / 90%                  |
| `packages/schemas`                     | 80% / 70%                  |
| `apps/api/src/modules/**/*.service.ts` | 85% / 75%                  |
| `apps/web/features/**/engine/**`       | 90% / 85%                  |

Coverage thresholds are enforced in the Vitest configs of those packages. Do not exclude files from coverage to meet thresholds.

## 7. Rules

- MUST NOT delete, skip (`.skip`, `.only` committed), or weaken assertions to make a suite pass. If a test reflects outdated requirements, update it in the same change that updates the spec, and say so in the report.
- Fixed defects MUST get a regression test named after the bug.
- Tests MUST NOT depend on execution order or on data created by other test files.
- Tests MUST NOT call real external services or production data.
- Flaky tests are fixed or quarantined with an issue link; never silently retried more than Playwright's configured `retries: 1` (CI only).
- When a test cannot be run locally (e.g. no emulator), state it in the task report.

## 8. Playwright Conventions

- Config at `apps/web/playwright.config.ts`: projects `chromium` (required), `firefox` (smoke tag `@smoke` only); `baseURL` from env; `trace: 'on-first-retry'`.
- Authentication via an API-based fixture (`registerAndLogin()` creates a verified user directly through a test-only seeding helper calling the API e2e utilities) — do not click through registration in every test.
- Selectors: `getByRole`/`getByLabel` first, `getByTestId` when ambiguous; never CSS class selectors.

**M4-04 SCREEN privacy:** Test both modes with built Chrome and Firefox. With synthetic sensitive and benign surfaces, inspect the worker, outgoing requests, mock-provider calls, quota and persisted verdicts across baseline, heartbeat and confirmation. Cover pause races and worker failure; distinguish a request already sent from a new dispatch. AC-SCR-17…20 are release gates, not inferred from a clean docs check.

CR-0021: use synthetic light/dark switches, visually similar unrelated pages, freezes, brief Alt-Tab, cursor noise, video and scroll; count ordinary triggers separately from mandatory heartbeat/confirmation. Benchmark comparison separately from end-to-end capture on desktop Chrome, Edge and Firefox. Verify actual picker behavior, genuine faults versus dismissal, and locale-complete verdict history without personal captures.

To reproduce the CR-0021 synthetic smoke from the repository root, run `pnpm --filter @fokuslah/web exec node tools/check-visual-probe.mjs` with Chrome, Edge and Playwright Firefox installed. It uses generated canvas pixels (no display picker or camera), exercises the actual worker and cadence, and emits one timing record per browser. A zero duration can be below the browser timer’s resolution. A passing smoke is not independent privacy review, a blind quality measurement or the minimum-device performance matrix.
