# CR-0006: Enumerate the auth endpoints exempt from account-status gates

| Field                         | Value                              |
| ----------------------------- | ---------------------------------- |
| Status                        | APPLIED                            |
| Requested by                  | Agent review of M1-01 (2026-12-01) |
| Date                          | 2026-12-01                         |
| Phase                         | P1                                 |
| Type                          | CLARIFICATION                      |
| Breaking for implemented code | no                                 |

## 1. Request (verbatim)

> `permissions.md` §2 allows "Auth endpoints" for `PENDING_VERIFICATION` and `PENDING_DELETION` without enumerating them. `logout`/`logout-all` therefore opt out of both gates while `GET`/`DELETE /auth/sessions` stay gated, which is two readings of the same sentence. Either apply both decorators to the sessions endpoints too, or enumerate the permitted endpoints in `permissions.md` §2 via a CR and match the code to it.

(Reviewer finding on `feat/m1-01-auth`, M1-01.)

## 2. Interpretation

- §2 needs a list, not a phrase, because each auth route makes a different promise:

  | Route                                             | Purpose                     | Gate reading                                    |
  | ------------------------------------------------- | --------------------------- | ----------------------------------------------- |
  | `POST /auth/register`, `/login`                   | public                      | —                                               |
  | `POST /auth/refresh`                              | public, session transport   | —                                               |
  | `POST /auth/verify-email`                         | public                      | —                                               |
  | `POST /auth/forgot-password`                      | public                      | —                                               |
  | `POST /auth/reset-password`                       | public                      | —                                               |
  | `POST /auth/resend-verification`                  | unverified account recovery | `@AllowUnverified()`                            |
  | `POST /auth/logout`, `/logout-all`                | end the session             | `@AllowUnverified()`, `@AllowPendingDeletion()` |
  | `GET /auth/sessions`, `DELETE /auth/sessions/:id` | device administration       | gated (ACTIVE only)                             |

- Rationale for keeping session management gated: an unverified account has not proven ownership of the address, and a pending-deletion account is mid-teardown; neither needs a device list, while both must always be able to **sign out**. Signing out must never be blocked, otherwise the client keeps a live refresh cookie.
- This is also the only endpoint pair in M1 that exercises the verification gate end to end (`AC-AUTH-03`'s own `POST /focus-sessions` arrives in M2-03), so gating it is not just a preference — it keeps the gate provable.
- No code change is required: M1-01 already implements this mapping. The CR aligns `permissions.md` §2 with it.

## 3. Decisions

| #   | Question                                                       | Decision                                                                                     | Decided by                        |
| --- | -------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | --------------------------------- |
| 1   | Replace "Auth endpoints" in §2 with an explicit endpoint list? | Yes — §2 lists the routes per status, as in §2 above                                         | agent recommendation (needs user) |
| 2   | Are `GET`/`DELETE /auth/sessions` exempt while unverified?     | No — session administration requires `ACTIVE`; `logout`/`logout-all` remain always available | agent recommendation (needs user) |
| 3   | Does `PENDING_DELETION` also keep `logout`?                    | Yes — a user cancelling a deletion or abandoning it must be able to end the session          | agent recommendation              |

## 4. Impact Analysis

### 4.1 Documentation edits (in apply order)

| #   | File & section                    | Edit                                                                                                     | New/changed IDs |
| --- | --------------------------------- | -------------------------------------------------------------------------------------------------------- | --------------- |
| 1   | `docs/business/permissions.md` §2 | Replace "Auth endpoints" with the explicit route list for both statuses; note that logout is never gated | —               |

### 4.2 Code & roadmap impact

| Area                                          | Impact                                                                            |
| --------------------------------------------- | --------------------------------------------------------------------------------- |
| Implemented WPs affected (from PROJECT_STATE) | M1-01 Auth — no code change; tests already assert both behaviours (`auth.e2e.ts`) |
| New / changed WPs in ROADMAP                  | none                                                                              |
| Database / API breaking?                      | no — no response codes change                                                     |
| New dependencies / ADR needed?                | no                                                                                |

### 4.3 Risks & open points

- If the user prefers the literal phrase (every `/auth` route exempt), then `GET`/`DELETE /auth/sessions` gain `@AllowUnverified()`/`@AllowPendingDeletion()` and M1-01's only end-to-end proof of the verification gate disappears until `POST /focus-sessions` exists (M2-03). The gate would then be covered by `AccountStatusGuard` unit tests only.
- Approval needed before editing `permissions.md` (AGENTS.md §8.2).

## 5. Application Log

| Commit    | Summary                                                                              |
| --------- | ------------------------------------------------------------------------------------ |
| `8f5378c` | `docs(docs): enumerate the auth endpoints exempt from status gates` (permissions §2) |

`pnpm docs:check`: pass (153 files, 492 IDs, 869 references; 0 errors, 0 warnings)
