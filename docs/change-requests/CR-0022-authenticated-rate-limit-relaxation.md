# CR-0022: Authenticated Rate-Limit Relaxation

| Field                         | Value                                      |
| ----------------------------- | ------------------------------------------ |
| Status                        | APPLIED                                    |
| Requested by                  | User (chat, 2026-12-03)                    |
| Date                          | 2026-12-03                                 |
| Phase                         | P1                                         |
| Type                          | CHANGE_BEHAVIOR                            |
| Breaking for implemented code | no (tests updated; no API contract change) |

## 1. Request (verbatim)

> Okay, for now, try to make changes to the system (including related parts). The system will don't have rate-limit for GET-type requests (as well as others that only retrieves data), websocket connections, if the user is log in. For POST-related task, reduce the cooldown by 50% of 2x the rate. Non-login user rate limit remains the same.

## 2. Interpretation

- Authenticated users (valid JWT) are no longer throttled on read-only requests: `GET` (and any other retrieval route) skips the global/default HTTP throttlers entirely.
- Anonymous requests keep the documented limits unchanged (60/min per IP global; per-route auth limits as documented).
- For authenticated users on write-type requests (`POST`, `PATCH`, `PUT`, `DELETE` — "POST-related"), the allowed rate is doubled (2x limit, same window; equivalently the retry cooldown halves by 50%).
- Auth routes are the abuse surface for not-yet-authenticated callers, so they stay as documented **except** `POST /auth/refresh`, whose per-auth-session limit doubles for a valid session (30/min → 60/min) — decided with the user.
- WebSocket _connections_ were never throttled; the inbound per-socket _event_ limits double for authenticated sockets: `companion:signal` ≤ 4/s, `enforcement:ack` ≤ 10/s, `extension:active-tab` ≤ 4/s, `companion:calibration`/`companion:hand-profile` interval halves to 2.5 s (last-write-wins unchanged), heartbeat interval is left at its protocol value (decided below).
- The AI daily quota (600/day/user), notification throttle (3/4 h) and other non-throttler budgets are **excluded** — they are cost/anti-abuse budgets, not throughput rate limits (decided with the user).
- Account-status gates, guards order (JwtAuthGuard → ThrottlerGuard) and tracker keying (user id when authenticated, IP otherwise) are unchanged.

## 3. Decisions

| #   | Question                                                        | Decision                                                                                                                                                               | Decided by                     |
| --- | --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| 1   | Which auth routes relax?                                        | Only `POST /auth/refresh` (30 → 60/min for a valid session). Login/register/forgot-password stay as documented (anonymous-by-design abuse surfaces).                   | user ("Double refresh only")   |
| 2   | Meaning of "reduce the cooldown by 50% of 2x the rate"          | Double the request limit, keep the window (2x rate; cooldown between allowed attempts halves). No TTL change.                                                          | user ("2x the rate")           |
| 3   | Does 2x apply to AI daily quota and other non-throttler quotas? | No — excluded.                                                                                                                                                         | user ("Excluded")              |
| 4   | What exactly relaxes for "websocket connections"?               | Inbound per-socket event limits double for authenticated sockets; the connection itself was never throttled and stays unlimited.                                       | user ("2x inbound events too") |
| 5   | Does `session:heartbeat` (1 per 5 s) double?                    | No. It matches the 15 s client heartbeat cadence and protects relay ordering; it is a protocol correctness floor, not throughput. Agent recommendation, recorded here. | agent (flagged in CR)          |
| 6   | Are health endpoints affected?                                  | No — already `@SkipThrottle`.                                                                                                                                          | agent (follows existing spec)  |

## 4. Impact Analysis

### 4.1 Documentation edits (in apply order)

| #   | File & section                                      | Edit                                                                                                                                                                                      | New/changed IDs                                                                                   |
| --- | --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| 1   | `docs/business/feature-rules.md` §13                | New rows: authenticated HTTP multiplier (2), authenticated refresh limit (60/min), authenticated realtime multipliers (signal 4/s, ack 10/s, active-tab 4/s, calibration interval 2.5 s). | `AUTH_RATE_AUTHENTICATED_MULTIPLIER`, `AUTH_REFRESH_AUTHENTICATED_PER_MINUTE`, realtime constants |
| 2   | `docs/features/auth.md` FR-AUTH-12                  | Note the authenticated refresh relaxation (60/min per valid session); anonymous limits unchanged.                                                                                         | FR-AUTH-12 (amended)                                                                              |
| 3   | `docs/architecture/realtime.md` §3 (inbound limits) | Doubled authenticated inbound event limits; connection throttling stays absent.                                                                                                           | —                                                                                                 |
| 4   | `docs/standards/security.md` §3 (rate limiting)     | Authenticated: read-only requests unthrottled, write requests 2x; anonymous unchanged.                                                                                                    | —                                                                                                 |
| 5   | `docs/architecture/api.md` §6 (middleware order)    | Note the method-aware throttler behavior after JwtAuthGuard.                                                                                                                              | —                                                                                                 |
| 6   | `docs/ROADMAP.md`, `docs/PROJECT_STATE.md`          | No new WP — change is delivered inside the existing M1/M3/M7 code; state log entry.                                                                                                       | —                                                                                                 |
| 7   | `docs/CHANGELOG.md` `[Unreleased]`                  | api entry.                                                                                                                                                                                | —                                                                                                 |

### 4.2 Code & roadmap impact

| Area                                          | Impact                                                                                       |
| --------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Implemented WPs affected (from PROJECT_STATE) | M1-01 (auth throttlers), M3-04/M7 (realtime gateway limits) — behavior change, tests updated |
| New / changed WPs in ROADMAP                  | none (applied directly; covered by CR)                                                       |
| Database / API breaking?                      | no — no endpoint, schema or error-code change; only 429 thresholds                           |
| New dependencies / ADR needed?                | no                                                                                           |

### 4.3 Risks & open points

- Skipping the throttler on authenticated GETs removes the last DoS backstop for a stolen token; accepted by the user (session revocation and 15-min access-token TTL remain the controls).
- Doubling inbound companion/extension event limits increases worst-case relay load; limits remain per-socket, and malformed payloads still charge the window.
- `session:heartbeat` deliberately not doubled (decision 5) — revisit if the client heartbeat cadence changes.

## 5. Application Log

| Commit      | Summary                                                                                     |
| ----------- | ------------------------------------------------------------------------------------------- |
| `d5b902f`   | shared: multiplier constants                                                                |
| `67c2513`   | api: throttler budgets (read-skip + 2x writes) with unit tests                              |
| `68aab4c`   | api: refresh limit resolves session liveness (60/min live)                                  |
| `4fe241d`   | api: doubled inbound socket event budgets                                                   |
| `1a60d0b`   | tests: e2e coverage for all three surfaces                                                  |
| docs commit | feature-rules §13, auth.md FR-AUTH-12, realtime.md §3, security.md §3, api.md §6, CHANGELOG |

`pnpm docs:check`: pass (0 errors, 0 warnings)
