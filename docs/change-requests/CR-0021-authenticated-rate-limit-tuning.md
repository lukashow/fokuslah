# CR-0021: Authenticated rate limit tuning (refresh 60/min, global budget 480/min)

| Field                         | Value                     |
| ----------------------------- | ------------------------- |
| Status                        | APPLIED                   |
| Requested by                  | user                      |
| Date                          | 2026-12-03                |
| Phase                         | P1                        |
| Type                          | CHANGE_BEHAVIOR           |
| Breaking for implemented code | no                        |

## 1. Request (verbatim)

> For logged in user, auth refresh becomes 60, and increase the authenticated budget to 480 requests per min.

## 2. Interpretation

- The per-route refresh throttle on `POST /auth/refresh` (FR-AUTH-12) rises from 30/min to **60/min per auth session** (keyed by refresh token, unchanged).
- The global HTTP budget for **authenticated** requests rises from 120/min to **480/min per user** (`clientBudget` in `apps/api/src/http.module.ts`).
- Anonymous limits are untouched: 60/min per IP stays.
- All other FR-AUTH-12 per-route limits (login, register, forgot-password) are untouched.
- Exceeding any limit still returns `429 RATE_LIMITED` with `Retry-After`.
- Motivation (inferred): 120/min is too tight for authenticated clients with many concurrent operations (realtime dashboard, calendar, analytics, SDK retries after refresh); 30/min refresh was too tight for multi-tab silent refresh + SDK single-flight retries.

## 3. Decisions

| #   | Question                                                                                          | Decision | Decided by                |
| --- | ------------------------------------------------------------------------------------------------- | -------- | ------------------------- |
| 1   | Is 60/min keyed per auth session (per refresh token) as today, or per user?                       | Keep existing keying (per refresh token, i.e. per auth session). The user said "for logged in user" but the existing rule and keying is per session; only the number changes. | user (approved as proposed) |
| 2   | Does the anonymous 60/min per IP global budget change too?                                        | No — user only asked for the authenticated budget. | user (approved as proposed) |
| 3   | Should the 480/min value become a named constant in `limits.ts` (§13 table row) or stay inline in `http.module.ts`? | Add `AUTHENTICATED_GLOBAL_PER_MINUTE = 480` (and `ANONYMOUS_GLOBAL_PER_IP_PER_MINUTE = 60`) to `limits.ts` so the §13 table stays the single source of truth for all rate limits. | user (approved as proposed) |

## 4. Impact Analysis

### 4.1 Documentation edits (in apply order)

| #   | File & section                                     | Edit                                                                        | New/changed IDs |
| --- | -------------------------------------------------- | --------------------------------------------------------------------------- | --------------- |
| 1   | `docs/standards/security.md` §Rate limiting (line 31) | Change "120 req/min per user (authenticated)" → "480 req/min per user (authenticated)"; anonymous 60/min per IP unchanged | — |
| 2   | `docs/business/feature-rules.md` §13 (line 489–490) | `AUTH_LOGIN_IP_EMAIL_PER_MINUTE` / `AUTH_LOGIN_IP_PER_MINUTE` row unchanged; `AUTH_REGISTER_IP_PER_HOUR` / `AUTH_FORGOT_EMAIL_PER_HOUR` / `AUTH_REFRESH_PER_MINUTE` row: 30 → 60 per auth session; **add new row** `AUTHENTICATED_GLOBAL_PER_MINUTE` / `ANONYMOUS_GLOBAL_PER_IP_PER_MINUTE` = 480 / 60 | new constants |
| 3   | `docs/features/auth.md` FR-AUTH-12 (line 38)       | "refresh 30/min per auth session" → "refresh 60/min per auth session"        | FR-AUTH-12 (revised) |
| 4   | `docs/CHANGELOG.md` `[Unreleased]`                 | Add entries for both changes                                                 | — |

### 4.2 Code & roadmap impact

| Area                                          | Impact |
| --------------------------------------------- | ------ |
| Implemented WPs affected (from PROJECT_STATE) | M1-01 Auth (per-route refresh throttler, `AUTH_REFRESH_PER_MINUTE`), M0-05 API foundation (global `clientBudget`) |
| New / changed WPs in ROADMAP                  | None — constants + guard values only, no new functionality |
| Database / API breaking?                      | No. No schema, endpoint, or error-code change; `429 RATE_LIMITED` behavior and `Retry-After` unchanged |
| New dependencies / ADR needed?                | No — same `@nestjs/throttler` + Redis storage |

Implementation (after approval, via code changes on a `fix/` or `feat/` branch):

1. `packages/shared/src/constants/limits.ts`: `AUTH_REFRESH_PER_MINUTE` 30 → 60; add `AUTHENTICATED_GLOBAL_PER_MINUTE = 480` and `ANONYMOUS_GLOBAL_PER_IP_PER_MINUTE = 60` (move the inline 120/60 in `http.module.ts` into named constants).
2. `apps/api/src/http.module.ts`: `clientBudget` uses the new constants (authenticated 480, anonymous 60).
3. `apps/api/src/modules/auth/auth-rate-limit.decorator.ts`: no change (reads the constant).
4. Tests: adjust any test asserting the 30/min refresh limit or the 120/min global budget; add/refresh coverage for the new values (AC-AUTH-09 refresh case if present; global-budget boundary test in `boundary.e2e.ts`).
5. Regenerate nothing (no contract change). `pnpm --filter @fokuslah/api lint`, `typecheck`, scoped unit + e2e tests.

### 4.3 Risks & open points

- **480/min per user is generous** (8 req/s sustained). It is per user, keyed on verified JWT identity, so it cannot be used for cross-user flooding; abuse by a compromised account is bounded by per-route limits where they exist. Consider whether analytics/calendar polling clients actually need this headroom, or whether a lower value (e.g. 240) would suffice — user should confirm.
- Refresh 60/min per session: with the 10 s concurrency grace and SDK single-flight refresh, 60/min is ample for multi-tab clients; reuse-detection and rotation logic are unaffected.
- Open: decisions 1–3 in §3 await user confirmation.

## 5. Application Log

| Commit | Summary |
| ------ | ------- |
| 9c9b0e5 | Proposal (status PROPOSED) |
| dab8143 | Apply spec values: `feature-rules.md` §13, `security.md`, `features/auth.md` FR-AUTH-12, `CHANGELOG.md` |
| 478ebf7 | `limits.ts`: `AUTH_REFRESH_PER_MINUTE` 30 → 60; add `AUTHENTICATED_GLOBAL_PER_MINUTE` / `ANONYMOUS_GLOBAL_PER_IP_PER_MINUTE` |
| 60b0854 | `http.module.ts`: global budget from shared constants (480 authenticated / 60 anonymous per IP) |

`pnpm docs:check`: 0 error(s), 0 warning(s) (182 files, 605 IDs, 1410 references)
