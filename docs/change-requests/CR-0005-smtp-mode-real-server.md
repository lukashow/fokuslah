# CR-0005: Configurable real SMTP for transactional email (dev flag, Mailpit stays test-only)

| Field                         | Value                                                     |
| ----------------------------- | --------------------------------------------------------- |
| Status                        | PROPOSED                                                  |
| Requested by                  | User (chat, 2026-12-01)                                   |
| Date                          | 2026-12-01                                                |
| Phase                         | P1 (infrastructure; applies from M1 email sending onward) |
| Type                          | CHANGE_BEHAVIOR                                           |
| Breaking for implemented code | no (additive env vars; `SMTP_URL` dev default unchanged)  |

## 1. Request (verbatim)

> Currently the system uses a Mailpit. Propose to change it to connect to SMTP server to send mail. SMTP mail details can be provided in .env through .env.example

Answered follow-up (verbatim):

> These already in .env. PROD_SMTP_SERVER_URL=c5.my-control-panel.com:465
> PROD_SMTP_SERVER_USERNAME=noreply@fokuslah.lukas.how
> PROD_SMTP_SERVER_PASSWORD=<hidden>. Place them on .env.example as well.

> Make a flag to control using either DEVELOPMENT or PRODUCTION SMTP server

> Use Mailpit one. And also, as told you before.

## 2. Interpretation

- Transactional email (FR-NTF-05) should be able to reach a **real external SMTP server** in any environment, configured purely through env vars documented in `.env.example`.
- Production intent is already real SMTP (ADR 0016: "Nodemailer over SMTP"); today that means a single `SMTP_URL`. This CR makes the real server configurable with **discrete credentials** (`PROD_SMTP_SERVER_URL`, `PROD_SMTP_SERVER_USERNAME`, `PROD_SMTP_SERVER_PASSWORD`) and adds an explicit mode flag.
- The requester's own `.env` already holds `PROD_SMTP_*` values (host `c5.my-control-panel.com:465`, user `noreply@fokuslah.lukas.how`, password private). The CR documents **variable names only** in `.env.example`; real credentials never enter the repo.
- Local development keeps **Mailpit** as the default catcher (`docker compose up` unchanged; `SMTP_URL=smtp://127.0.0.1:1025` unchanged) per decision #3.
- Automated tests keep asserting emails through the Mailpit HTTP API; no test changes.
- **Secrets rule:** `.env` is git-ignored; the pasted password must be rotated (see §4.3) and never committed.

## 3. Decisions

| #   | Question                           | Decision                                                                                                                                           | Decided by                        |
| --- | ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| 1   | Env shape for the real SMTP server | Discrete `PROD_SMTP_SERVER_URL` (host:port), `PROD_SMTP_SERVER_USERNAME`, `PROD_SMTP_SERVER_PASSWORD` (+ existing `MAIL_FROM`)                     | user (verbatim)                   |
| 2   | How to switch Mailpit vs real SMTP | `SMTP_MODE` = `DEVELOPMENT` \| `PRODUCTION`: `DEVELOPMENT` uses the local Mailpit `SMTP_URL`; `PRODUCTION` builds the transport from `PROD_SMTP_*` | user (verbatim)                   |
| 3   | Local dev default                  | Mailpit stays the compose default and `SMTP_MODE=DEVELOPMENT` default; `.env.example` documents the real-SMTP path.                                | user (verbatim "Use Mailpit one") |
| 4   | Automated tests                    | Unchanged: Mailpit HTTP API assertions, CI service, `MAILPIT_URL_TEST`.                                                                            | user (agent recommendation)       |
| 5   | `.env.example` content             | Document `SMTP_MODE`, `PROD_SMTP_*` names with empty placeholders and a never-commit-secrets comment.                                              | user (agent recommendation)       |

## 4. Impact Analysis

### 4.1 Documentation edits (in apply order)

| #   | File & section                                              | Edit                                                                                                                                                               | New/changed IDs  |
| --- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------- |
| 1   | `docs/features/notifications.md` §4 FR-NTF-05               | Update: email transport selection via `SMTP_MODE` (`DEVELOPMENT` → Mailpit `SMTP_URL`, `PRODUCTION` → `PROD_SMTP_*`); rest unchanged                               | FR-NTF-05 (text) |
| 2   | `docs/architecture/deployment.md` §4 Configuration Contract | Add `SMTP_MODE`, `PROD_SMTP_SERVER_URL`, `PROD_SMTP_SERVER_USERNAME`, `PROD_SMTP_SERVER_PASSWORD` rows (secrets, empty defaults, rotation note); keep Mailpit rows | —                |
| 3   | `docs/architecture/deployment.md` §4 example-file paragraph | Mention that `.env.example` documents the real-SMTP variables with placeholders only                                                                               | —                |
| 4   | `docs/adr/0016-push-notifications.md` Decision              | Amend: transactional email uses Nodemailer over SMTP with an explicit `SMTP_MODE` switch — Mailpit in development, real SMTP in production                         | —                |
| 5   | `docs/ROADMAP.md` M1-01 row                                 | Extend _Done when_ only if auth e2e relies on the mode switch (it does not; tests unchanged — add note "SMTP mode switch covered by env validation tests")         | M1-01 (text)     |
| 6   | `docs/CHANGELOG.md` `[Unreleased]`                          | Add `config:`/`repo:` entry for the new env vars and mode switch                                                                                                   | —                |
| 7   | `AGENTS.md`/`DEVELOPER_GUIDELINES.md`                       | No change (no agent workflow change)                                                                                                                               | —                |

Also (non-docs, listed for traceability; implemented in code, not by this CR): `.env.example` gains `SMTP_MODE`, `PROD_SMTP_*` placeholder lines; `apps/api/src/config/env.ts` gains the new vars + validation (`SMTP_MODE` enum; `PROD_SMTP_*` required when `SMTP_MODE=PRODUCTION`), and the mailer transport factory switches on `SMTP_MODE`.

### 4.2 Code & roadmap impact

| Area                                          | Impact                                                                                                                                                                                 |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Implemented WPs affected (from PROJECT_STATE) | M0-08 (infra/`.env.example`/compose docs) — additive only, no rework. M1-01 (in progress) email sending will read the mode switch once implemented.                                    |
| New / changed WPs in ROADMAP                  | None required; the change rides the existing M1-02 notifications work. Optional: fold the transport switch into M1-02 _Done when_ as "SMTP_MODE env validation covered by unit tests". |
| Database / API breaking?                      | No. Configuration-only; no endpoint, schema, or error-code change.                                                                                                                     |
| New dependencies / ADR needed?                | None (Nodemailer already approved via ADR 0016). ADR 0016 amended by this CR — no new ADR.                                                                                             |

### 4.3 Risks & open points

- **Secret exposure:** the production SMTP password was pasted into a chat conversation. It MUST be rotated by the user and never committed; `.env.example` carries names only. Flagged to the user.
- `SMTP_MODE=PRODUCTION` locally sends **real email** to real addresses (verification links); misuse during development can hit real inboxes and the provider's sending limits.
- `.env.example` defaults keep `SMTP_MODE=DEVELOPMENT` so a fresh checkout never sends real mail.
- Tests must never depend on `SMTP_MODE`; e2e keeps the Mailpit path regardless of mode.
- Provider deliverability (SPF/DKIM) is outside the repo; noted for the deployment runbook, not specced here.

## 5. Application Log

| Commit | Summary  |
| ------ | -------- |
| —      | Proposed |

`pnpm docs:check`: pass
