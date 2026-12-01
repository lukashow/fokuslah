# CR-0007: Bound NR-02 dedupe for notifications that have no in-app record

| Field                         | Value                              |
| ----------------------------- | ---------------------------------- |
| Status                        | APPLIED                            |
| Requested by                  | Agent review of M1-02 (2026-12-01) |
| Date                          | 2026-12-01                         |
| Phase                         | P1                                 |
| Type                          | CLARIFICATION                      |
| Breaking for implemented code | no                                 |

## 1. Request (verbatim)

> The new 24 h Redis claim makes NR-02 time-bounded for types with no in-app row (`TASK_BLOCK_STARTING`, users with `IN_APP` off). The §13 row says "the notification row remains the durable record", which is false for exactly those types; NR-02 in `docs/business/notifications.md` was not touched. State the window in NR-02 via a CR (or make the claim durable for push-only types) and correct the §13 wording.

(Reviewer finding on `feat/m1-02-notifications-core`, M1-02.)

## 2. Interpretation

- For notifications with an `IN_APP` channel, NR-02 stays absolute: the partial unique index on `(user_id, dedupe_key)` makes duplication impossible for the life of the row.
- For deliveries with **no persisted row** — `EMAIL`-only critical types and push-only types such as `TASK_BLOCK_STARTING` — "already created" has to live somewhere. M1-02 uses a Redis claim with a 24 h TTL (`NOTIFICATION_DEDUPE_TTL_HOURS`); after the TTL a re-fired trigger could deliver again.
- Every catalog dedupe key is event-scoped (`GOAL_ACHIEVED:{period}:{periodStart}`, `SESSION_HOST_LOST:{sessionId}`, `BLOCK_START:{taskBlockId}`, …), so 24 h exceeds the lifetime of every trigger that exists today. The window is a safety net, not a behavioural change for current callers.

## 3. Decisions

| #   | Question                                                   | Decision                                                                                  | Decided by                        |
| --- | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------- | --------------------------------- |
| 1   | Make dedupe durable for row-less types (new table/outbox)? | No — a Redis claim with a TTL matches the event-scoped keys without persisting content    | agent recommendation (needs user) |
| 2   | State the window in NR-02?                                 | Yes: NR-02 gains "for notifications without an in-app record the key is claimed for 24 h" | agent recommendation (needs user) |
| 3   | Keep `NOTIFICATION_DEDUPE_TTL_HOURS = 24` in §13?          | Yes (already added); §13 wording corrected to name the window                             | agent recommendation              |

## 4. Impact Analysis

### 4.1 Documentation edits (in apply order)

| #   | File & section                       | Edit                                                                           | New/changed IDs |
| --- | ------------------------------------ | ------------------------------------------------------------------------------ | --------------- |
| 1   | `docs/business/notifications.md` §3  | NR-02 gains the 24 h claim sentence for notifications without an in-app record | —               |
| 2   | `docs/business/feature-rules.md` §13 | Already corrected to reference this CR                                         | —               |

### 4.2 Code & roadmap impact

| Area                                          | Impact                                                                |
| --------------------------------------------- | --------------------------------------------------------------------- |
| Implemented WPs affected (from PROJECT_STATE) | M1-02 — no code change; `NOTIFICATION_DEDUPE_TTL_HOURS` already ships |
| New / changed WPs in ROADMAP                  | none                                                                  |
| Database / API breaking?                      | no                                                                    |
| New dependencies / ADR needed?                | no                                                                    |

### 4.3 Risks & open points

- If the user prefers absolute dedupe for push-only types, the alternative is a small persisted `notification_claims` table (needs a domain-model addition); that is a larger change than the current WP.
- Approval is required before editing `business/notifications.md` (AGENTS.md §8.2).

## 5. Application Log

| Commit    | Summary                                                                                     |
| --------- | ------------------------------------------------------------------------------------------- |
| `0a12f31` | `docs(docs): state the dedupe window for row-less notifications` (NR-02, feature-rules §13) |

`pnpm docs:check`: pass (153 files, 492 IDs, 869 references; 0 errors, 0 warnings)
