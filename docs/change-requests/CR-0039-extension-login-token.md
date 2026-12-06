# CR-0039: 8-Character One-Time Extension Login Token

| Field                         | Value             |
| ----------------------------- | ----------------- |
| Status                        | APPLIED           |
| Requested by                  | Stuck Queue Valley |
| Date                          | 2026-12-06        |
| Phase                         | P1 (M1-04 / M7)   |
| Type                          | NEW_FEATURE       |
| Breaking for implemented code | no                |

## 1. Request (verbatim)

> 旧的extension的login endpoint 我们换成一个login token — 就是每个acc要pair extension的时候generate一个 8digit/letter token — 就在原本的endpoint
>
> /fk-implement create a new branch that based on the latest commit (either the github or local version) , then implement the extension token stuff, makesure the cr numbering dont conflict.

## 2. Interpretation

- Users who sign up via Google, GitHub, or Firebase Email/Password have no local Fokuslah! `passwordHash`, so they cannot log into the existing Browser Extension popup (which posts `{ email, password }` to `POST /api/v1/auth/login`).
- Rather than requiring changes to `apps/extension` or forcing passwordless users to create a permanent password, an authenticated `ACTIVE` Web user can generate a **single-use, 5-minute, 8-character login code** (`POST /api/v1/auth/extension-login-token`) from **Settings → Devices**.
- The code uses an unambiguous 32-character alphabet (`ABCDEFGHJKLMNPQRSTUVWXYZ23456789`), is stored **only as a SHA-256 hash in Redis** (no Postgres table or migration), and is accepted case-insensitively as the `password` field of the existing `POST /api/v1/auth/login` endpoint.
- On a valid match, the Redis key is **atomically consumed (deleted)** so concurrent or repeated uses fail, an audit event is recorded, and `POST /api/v1/auth/login` returns normal Fokuslah! access + refresh JWTs.
- Legacy `passwordHash` login on `POST /api/v1/auth/login` remains unchanged as the fallback when no active token matches.

## 3. Decisions

| #   | Question                                  | Decision                                                              | Decided by                           |
| --- | ----------------------------------------- | --------------------------------------------------------------------- | ------------------------------------ |
| 1   | Code length and alphabet                  | 8 chars from unambiguous 32-char alphabet (`A-Z` minus `I/L/O` + `2-9`) | user accepted recommendation        |
| 2   | Code TTL and reuse policy                 | 5 minutes (`300 s`), strictly single-use (atomic consume in Redis)    | user accepted recommendation         |
| 3   | Account status eligibility                | `ACTIVE` accounts only                                                | user accepted recommendation         |
| 4   | Extension changes required                | None — reuse existing `POST /api/v1/auth/login`                       | user                                 |
| 5   | Web UI placement                          | Settings → Devices card + link from Focus Extension Install dialog    | user accepted recommendation         |

## 4. Impact Analysis

### 4.1 Documentation edits (in apply order)

| #   | File & section                    | Edit                                                                            | New/changed IDs        |
| --- | --------------------------------- | ------------------------------------------------------------------------------- | ---------------------- |
| 1   | `docs/features/auth.md` §4, §6, §9, §10 | Add `POST /auth/extension-login-token`, Redis one-time login check, audit events, and `AC-AUTH-14` | `FR-AUTH-17`, `AC-AUTH-14` |
| 2   | `docs/change-requests/README.md`  | Index `CR-0039`                                                                 | `CR-0039`              |
| 3   | `docs/PROJECT_STATE.md` & `docs/CHANGELOG.md` | Record implementation and verification                                          | —                      |

### 4.2 Code & roadmap impact

| Area                                          | Impact                                                                 |
| --------------------------------------------- | ---------------------------------------------------------------------- |
| Implemented WPs affected (from PROJECT_STATE) | M1-01 / M1-04 Auth, M7-03 Extension (no extension code change)         |
| New / changed WPs in ROADMAP                  | None                                                                   |
| Database / API breaking?                      | No — zero DB migrations; additive `POST /auth/extension-login-token`   |
| New dependencies / ADR needed?                | None                                                                   |

### 4.3 Risks & open points

- Existing extension popup still labels the input "Password" until an optional future extension UI relabel; mitigated by clear 1-line instructions on the Web generation card.
- If Redis is transiently unavailable during `POST /auth/login`, the token check fails closed without breaking legacy `passwordHash` login.

## 5. Application Log

| Commit | Summary |
| ------ | ------- |
| `e35c96d1` | Apply `CR-0039` docs and `FR-AUTH-17` / `AC-AUTH-14` (renumbered from `CR-0036` on merge with `master`) |
| `da14a194` | Add shared token constants and `ExtensionLoginTokenResponseSchema` |
| `021f35f0` | Implement Redis-backed `POST /auth/extension-login-token`, atomic `/auth/login` consume, and API unit tests |
| `6fac2cf6` | Regenerate OpenAPI, TypeScript SDK, and `limits.generated.json` |
| `dd3b1945` | Add Settings → Devices login code card, Extension Install dialog link, `en`/`ms`/`zh-CN` translations, and Web unit tests |

`pnpm docs:check`: passed (197 files, 0 errors, 0 warnings)
