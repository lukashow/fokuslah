# CR-0028: Local Firebase Auth Emulator

| Field                         | Value                        |
| ----------------------------- | ---------------------------- |
| Status                        | APPLIED                      |
| Requested by                  | Fokuslah! maintainer         |
| Date                          | 2026-12-05                   |
| Phase                         | P1 (M1-04 developer tooling) |
| Type                          | TECH_DECISION                |
| Breaking for implemented code | No                           |

## 1. Request (verbatim)

> /fk-request-change
>
> Load the `fokuslah-web-feature`, `fokuslah-api-change` (for env/broker verification), and `fokuslah-commit` skills, and read `AGENTS.md`, `docs/PROJECT_STATE.md`, `docs/architecture/auth.md`, and `ADR 0032` before editing any files.
>
> ## Goal
>
> Add strictly development/test-only support for running the local **Firebase Auth Emulator** (`127.0.0.1:9099`) with Fokuslah! Web (`apps/web`) and API (`apps/api`) so developers can test Email/Password and simulated Google/GitHub sign-in locally without staging Firebase credentials or polluting staging users.
>
> ## Hard Security & Architecture Constraints
>
> - **Production hard-fail:** `FIREBASE_AUTH_EMULATOR_HOST` MUST be rejected on startup when `NODE_ENV === 'production'`. `NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL` MUST be ignored/rejected outside `NODE_ENV === 'development'`.
> - **Loopback only:** Both API (`FIREBASE_AUTH_EMULATOR_HOST`) and Web (`NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL`) MUST only accept loopback hosts (`127.0.0.1` or `localhost`) — reject any remote host.
> - **Approved stack only (`AGENTS.md` Rule 8):** Do NOT add `firebase-tools` to `package.json`. Developers invoke it on demand via `npx firebase-tools emulators:start --only auth`.
> - **Keep release flags OFF by default:** Do not change default-off flags in `.env.example` or production configs; do not change any REST API contract or OpenAPI schema.
> - Do not run `git push`, `git tag`, `git reset --hard`, or `git clean -fd`. Use small conventional commits with `Refs:` trailers.
>
> ## Implementation Plan
>
> ### 1. Local Emulator Config (`firebase.json` + `.env.example`)
>
> - Add a minimal root `firebase.json` configuring only the Auth emulator on port `9099` and Emulator UI on port `4001` (explicitly NOT `4000`, which collides with `apps/api`).
> - Document the optional commented-out emulator variables in `.env.example`:
>   - `# FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099`
>   - `# NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL=http://127.0.0.1:9099`
>     with a brief note showing the dummy local values (`FIREBASE_AUTH_PROJECT_ID=demo-fokuslah`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-fokuslah`, `NEXT_PUBLIC_FIREBASE_API_KEY=demo-api-key`, `NEXT_PUBLIC_FIREBASE_APP_ID=1:000000000000:web:demo`).
>
> ### 2. API Emulator Support (`apps/api/src/config/env.ts` & `apps/api/src/modules/auth/firebase-broker.ts`)
>
> - In `apps/api/src/config/env.ts`:
>   - Add optional `FIREBASE_AUTH_EMULATOR_HOST`.
>   - Enforce:
>     1. If `FIREBASE_AUTH_EMULATOR_HOST` is set and `NODE_ENV === 'production'`, fail validation immediately.
>     2. If `FIREBASE_AUTH_EMULATOR_HOST` is set, validate it targets loopback (`127.0.0.1:<port>` or `localhost:<port>`).
>     3. When `FEATURE_FIREBASE_AUTH=true`, allow `FIREBASE_AUTH_SERVICE_ACCOUNT_JSON_BASE64` to be omitted **only** when `NODE_ENV !== 'production'` and a valid loopback `FIREBASE_AUTH_EMULATOR_HOST` is set (`FIREBASE_AUTH_PROJECT_ID` is still required).
> - In `apps/api/src/modules/auth/firebase-broker.ts`:
>   - When `FIREBASE_AUTH_EMULATOR_HOST` is active in non-production and no service account JSON is provided, initialize the Firebase Admin app with `{ projectId: this.env.FIREBASE_AUTH_PROJECT_ID }` (letting `firebase-admin` use `FIREBASE_AUTH_EMULATOR_HOST` automatically) while preserving the existing strict production path when `FIREBASE_AUTH_EMULATOR_HOST` is unset.
>
> ### 3. Web Emulator Support (`apps/web/features/auth/firebase-client.ts`)
>
> - When `process.env.NODE_ENV === 'development'` and `process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL` is a valid loopback HTTP URL (`http://127.0.0.1:<port>` or `http://localhost:<port>`):
>   - Call `sdk.connectAuthEmulator(auth, emulatorUrl, { disableWarnings: true })` once right after `sdk.getAuth(app)` (guard against calling twice during Next.js HMR).
> - Outside `development`, never connect to any emulator URL.
>
> ### 4. Tests & Verification
>
> 1. Add unit tests in `apps/api` (`env.ts` + `firebase-broker.test.ts`):
>    - Rejects `FIREBASE_AUTH_EMULATOR_HOST` when `NODE_ENV === 'production'`.
>    - Rejects non-loopback `FIREBASE_AUTH_EMULATOR_HOST`.
>    - Allows omitting `FIREBASE_AUTH_SERVICE_ACCOUNT_JSON_BASE64` in `development`/`test` only when a valid loopback emulator host is configured.
> 2. Add unit tests in `apps/web/features/auth/__tests__/`:
>    - Calls `connectAuthEmulator` in development when `NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL` is a valid loopback URL.
>    - Ignores non-loopback URLs and never calls `connectAuthEmulator` in production.
> 3. Run:
>    - `pnpm --filter @fokuslah/api test`
>    - `pnpm --filter @fokuslah/api lint`
>    - `pnpm --filter @fokuslah/api typecheck`
>    - `pnpm --filter @fokuslah/web test`
>    - `pnpm --filter @fokuslah/web lint`
>    - `pnpm --filter @fokuslah/web typecheck`
>    - `pnpm docs:check`
> 4. Commit in small conventional commits and report exact commands to start the emulator + `pnpm dev`. Do not push.

## 2. Interpretation

- Run the Auth emulator and Emulator UI on developer loopback using the same demo project ID in the CLI, API and Web. Use only local PostgreSQL and Redis.
- Exercise the existing broker, Terms flow and Fokuslah! sessions with email/password and simulated Google/GitHub. Keep the Firebase email-verification requirement; get emulator verification links locally rather than expecting real email.
- Preserve deployed authentication, provider gates, dependency manifests, and all HTTP, database and SDK contracts.

## 3. Decisions

| #   | Question                               | Decision                                                                                                                                                                                                                                                                                                 | Decided by                                                            |
| --- | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| 1   | Who can use the emulator?              | API development/test and Web development only, with literal loopback hosts and a valid port. Reject the API variable in production even if the broker flag is off.                                                                                                                                       | User                                                                  |
| 2   | Where do tooling and credentials live? | On-demand CLI, root emulator config, commented examples, and a demo project with no service-account key or staging/production config. Both broker flags are opt-in locally; both GitHub proof flags stay off locally.                                                                                    | User constraints; local isolation details proposed                    |
| 3   | How does the auth boundary work?       | Allow only the validated emulator origin on development auth documents; do not widen other routes or route local emulator traffic through the deployed Firebase helper. Ignore emulator URLs in non-development Web builds. A bad or missing origin for the demo setup must not fall back to cloud Auth. | Approved; see [ADR 0033](../adr/0033-local-firebase-auth-emulator.md) |

## 4. Impact Analysis

### 4.1 Documentation edits (in apply order)

| #   | File & section                                                        | Edit                                                                                          | New/changed IDs                                    |
| --- | --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| 1   | [Auth feature](../features/auth.md), acceptance criteria              | Add a local broker smoke-test variant; real provider acceptance remains separate.             | Extend AC-AUTH-12 verification, no new requirement |
| 2   | [ADR 0033](../adr/0033-local-firebase-auth-emulator.md)               | Approve the local companion decision; ADR 0032 continues to govern cloud use.                 | ADR 0033                                           |
| 3   | [Auth architecture](../architecture/auth.md), Firebase broker         | Describe startup validation, emulator isolation, unchanged session semantics.                 | —                                                  |
| 4   | [Deployment architecture](../architecture/deployment.md) §2, §4       | Document loopback ports, local environment files, verification links and start/stop commands. | —                                                  |
| 5   | [Architecture overview](../architecture/overview.md), decision table  | Link the developer-only ADR; do not change dependency inventory.                              | ADR 0033                                           |
| 6   | [Security standard](../standards/security.md) §5                      | Record the exact development auth-page loopback allowance; production policy is unchanged.    | PRV-09                                             |
| 7   | [Roadmap](../ROADMAP.md), M1-04                                       | Add local verification evidence without changing production release gates.                    | M1-04                                              |
| 8   | [Project state](../PROJECT_STATE.md) and [Changelog](../CHANGELOG.md) | Log implementation and observed checks; record the developer-facing addition.                 | M1-04                                              |

No effects on product scope, user lifecycle, domain model, persisted data schema, permissions, realtime, jobs, Extension, Android, or FCM.

### 4.2 Code & roadmap impact

| Area                         | Impact                                                                                                                                                                                                                                                                                                             |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Local tooling                | Root `firebase.json` binds Auth (9099) and UI (4001) to loopback; `.env.example` gets comments only.                                                                                                                                                                                                               |
| API                          | Validate the host before Firebase can initialize, including when disabled. Require the project ID whenever the broker is enabled; require the cloud service account unless the validated local emulator is explicitly active. Keep project pinning, verified email, UID linking, Terms and local session issuance. |
| Web                          | Connect once per Auth instance, before persistence or any auth operation, including after HMR. Apply only the exact validated loopback origin to the relevant CSP directives on dev auth pages. Preserve production and non-auth CSP.                                                                              |
| Tests                        | Run requested package checks plus a real local smoke test: register, verify email via the emulator link, sign out/in and exercise simulated Google and GitHub. Prove cloud provider endpoints are not contacted in demo mode, and production startup rejects even an explicitly empty host variable.               |
| WPs, contracts, dependencies | M1-04 follow-up; no new WP, no DB migrations or REST/OpenAPI changes, no `firebase-tools` dependency.                                                                                                                                                                                                              |

### 4.3 Risks & open points

- The Admin SDK uses the process-level emulator setting. Test that the effective SDK setting cannot disagree with the validated setting. Tests must not leak this environment variable across cases.
- Keep GitHub's real verified-primary-email check out of emulator mode; simulated sign-in is not a pass for production OAuth or GitHub proof.
- Browser testing confirmed that the Firebase SDK's emulated redirect return still loads its Google-hosted iframe bootstrap. The requester approved that narrow script allowance for development auth documents only on 2026-12-05. Do not allow cloud Auth API or live OAuth provider traffic in emulator mode.

- The launcher pins `firebase-tools@15.38.1` and starts it with an explicit host-tool environment. The upstream local emulator picker is a separate document outside Fokuslah!'s CSP; its markup references `unpkg.com` and Google Fonts. That boundary is allowed only for the development emulator. Unexpected third-party requests from Fokuslah!'s app document fail the local verification.

[CR-0029](./CR-0029-first-party-email-actions.md) verifies the app-owned action route with codes generated by this loopback emulator; the production prohibition is unchanged.

## 5. Application Log

Approved by the requester on 2026-12-05. The follow-up approval permits only the SDK redirect bootstrap scripts on development auth documents.

| Commit     | Summary                                                                     |
| ---------- | --------------------------------------------------------------------------- |
| `1ac8ca82` | Apply local-only requirements and the bootstrap exception.                  |
| `02b8f5ca` | Add loopback emulator config and commented setup values.                    |
| `3074ce89` | Validate the API environment and isolate the emulator Admin broker.         |
| `4966be26` | Connect Web Auth once per SDK instance; constrain CSP and the helper route. |

Verification: Chromium and Firefox each passed email verification through a local link, simulated Google/GitHub signup, logout and returning login. Signup and returning login each returned HTTP 200; logout returned 204. Ordinary pages lacked the emulator and bootstrap CSP sources; the first-party cloud helper returned 404. Email sent no external browser requests; social needed only the approved SDK bootstrap and no cloud Auth or live OAuth calls.

The API auth tests passed 47/47, Web unit tests passed 328/328, API and Web lint/typecheck passed, and `pnpm docs:check` passed (192 files, 0 errors and warnings). The full API suite had 382 passes and six pre-existing UsersService `streamVolume` failures reproduced on unchanged `master`. A production-mode API process rejected `FIREBASE_AUTH_EMULATOR_HOST` with the broker flag off and exited 1. No release flags or contracts changed.
