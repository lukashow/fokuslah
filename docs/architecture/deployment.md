# Deployment & Environments

> **Authority:** Environments, containers, configuration contract, release process. Decision: [ADR 0017](../adr/0017-deployment-compose-vps.md). **Agents never deploy, push images, or touch production** (AGENTS.md approval list).

## 1. Environments

| Env        | Where                                                                                   | Purpose                                      |
| ---------- | --------------------------------------------------------------------------------------- | -------------------------------------------- |
| Local      | Developer machine: `docker compose up -d` (infra) + `pnpm dev` (apps)                   | Development                                  |
| CI         | GitHub Actions with service containers (Postgres, Redis, Mailpit)                       | Lint, typecheck, tests, builds, drift checks |
| Production | Single Linux VPS running Docker Compose (`deploy/docker-compose.prod.yml`) behind Caddy | Users                                        |

No staging environment in Phases 1–5 (can be added by duplicating the production compose with another domain).

## 2. Local Infrastructure (`docker-compose.yml` at repo root)

| Service        | Image                    | Ports                      | Notes                                                         |
| -------------- | ------------------------ | -------------------------- | ------------------------------------------------------------- |
| `postgres`     | `postgres:16-alpine`     | 5432                       | volume `postgres_data`; init script creates `fokuslah_test`   |
| `redis`        | `redis:7-alpine`         | 6379                       | volume `redis_data`; application runtime                      |
| `redis-test`   | `redis:7-alpine`         | 6380 (`REDIS_TEST_PORT`)   | disposable: no volume, persistence off; automated suites only |
| `mailpit`      | `axllent/mailpit`        | 1025 (SMTP), 8025 (UI/API) | catches all dev/test email                                    |
| `livekit` (P4) | `livekit/livekit-server` | 7880, 7881, 7882/udp       | `--dev` mode with dev keys                                    |

Remove the obsolete top-level `version:` key. Apps run on the host: web `:3000`, api `:4000`.

## 3. Production Topology (`deploy/`)

```text
deploy/
├── docker-compose.prod.yml
├── Caddyfile
├── .env.production.example    # documented variables, no values
└── README.md                  # runbook: first deploy, update, rollback, backup/restore
```

| Service        | Image                              | Notes                                                                                                               |
| -------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `caddy`        | `caddy:2`                          | TLS (Let's Encrypt), routes `/api/*` and `/socket.io/*` → `api:4000`, everything else → `web:3000`; HSTS; gzip/zstd |
| `web`          | `ghcr.io/<org>/fokuslah-web:<tag>` | Next.js `output: 'standalone'`                                                                                      |
| `api`          | `ghcr.io/<org>/fokuslah-api:<tag>` | NestJS + workers; volume `fokuslah_data:/data/fokuslah-data`                                                        |
| `migrate`      | same image as `api`                | one-shot: `node dist/migrate.js` (runs Drizzle migrations), `api` depends on it completing                          |
| `postgres`     | `postgres:16-alpine`               | volume; not exposed publicly                                                                                        |
| `redis`        | `redis:7-alpine`                   | AOF enabled; not exposed                                                                                            |
| `livekit` (P4) | `livekit/livekit-server`           | UDP ports open; TURN via LiveKit built-in                                                                           |

Dockerfiles: `apps/api/Dockerfile`, `apps/web/Dockerfile` — multi-stage using `turbo prune --docker <app>`, `pnpm install --frozen-lockfile`, non-root user, `NODE_ENV=production`, healthchecks hitting `/api/v1/health` and `/`.

## 4. Configuration Contract

`.env.example` at the repo root documents **every** variable used in development; `deploy/.env.production.example` documents production. Each app validates its env with Zod at startup and exits with a clear message on missing/invalid values.

| Variable                                                                                          | Used by          | Example (dev)                                                                                                                                    |
| ------------------------------------------------------------------------------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `NODE_ENV`                                                                                        | all              | `development`                                                                                                                                    |
| `DATABASE_URL`                                                                                    | api, db scripts  | `postgresql://fokuslah_user:<local-password>@127.0.0.1:5432/fokuslah_db`                                                                         |
| `DATABASE_URL_TEST`                                                                               | tests            | `…/fokuslah_test`                                                                                                                                |
| `E2E_SHORT_TIMERS`, `NEXT_PUBLIC_E2E_SHORT_TIMERS`                                                | api, web (test)  | `1` only in browser-test builds; rejected when `NODE_ENV=production`                                                                             |
| `REDIS_URL`                                                                                       | api              | `redis://localhost:6379`                                                                                                                         |
| `PORT`                                                                                            | api              | `4000`                                                                                                                                           |
| `TRUST_PROXY`                                                                                     | api              | `loopback` (Next/Caddy on the same host); use `false` for direct clients or a hop list such as `10.0.0.0/8` for a remote proxy                   |
| `WEB_APP_URL`                                                                                     | api (emails, QR) | `http://localhost:3000`                                                                                                                          |
| `CORS_ORIGINS`                                                                                    | api              | `http://localhost:3000` (comma-separated; exact approved extension origins added for P1 browser delivery)                                        |
| `JWT_ACCESS_SECRET`, `JWT_ACCESS_TTL`, `REFRESH_TOKEN_TTL_DAYS`, `COOKIE_SECURE`, `TERMS_VERSION` | api              | see auth.md                                                                                                                                      |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`                                                                   | seed             | dev values                                                                                                                                       |
| `SMTP_URL`, `MAIL_FROM`                                                                           | api              | `smtp://localhost:1025`, `Fokuslah! <no-reply@fokuslah.local>`                                                                                   |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`                                          | api              | generated with `pnpm --filter @fokuslah/api vapid:generate`                                                                                      |
| `FCM_SERVICE_ACCOUNT_JSON_BASE64`                                                                 | api (P1)         | secret                                                                                                                                           |
| `AI_PROVIDER`, `AI_MODEL_SCREEN`, `AI_MODEL_TEXT`, `AI_MODEL_PLANNING`, `AI_QUOTA_*`              | api              | Screen: mock in dev/test; see [API-only provider configuration](./ai.md#2-provider-configuration). Never expose keys or endpoint via client env. |
| `OPENAI_API_KEY`, `ILMU_API_KEY`, `ILMU_API_BASE_URL`, `ANTHROPIC_BASE_URL`, `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, `AI_PROVIDER_RETENTION_VERIFIED` | api only | Supply only the selected provider’s key; verify the configured account, model and endpoint before real dispatch. |
| `FILE_STORAGE_DIR`, `FILE_ENCRYPTION_KEYS`, `FILE_ENCRYPTION_ACTIVE_KEY_VERSION`                  | api              | `./fokuslah-data`, `1:<base64>`                                                                                                                  |
| `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`                                            | api (P4)         | dev keys                                                                                                                                         |
| `WORKERS_ENABLED`, `SWAGGER_ENABLED`, `LOG_LEVEL`                                                 | api              | `true`, `true`, `debug`                                                                                                                          |
| `FEATURE_BROWSER_ENFORCEMENT`                                                                     | api              | Default false. Human-controlled P1 browser release gate for extension registration, web enforcement and tab signals; never enables Android.      |
| `FEATURE_ENFORCEMENT` (Android blocking, P1), `FEATURE_AI_PLANNING`, `FEATURE_SOCIAL`             | api              | `false` until humans enable it at release                                                                                                        |
| `NEXT_PUBLIC_*`, `API_INTERNAL_URL`                                                               | web              | see frontend.md §13                                                                                                                              |
| `WXT_API_URL`, `WXT_REALTIME_URL`, `WXT_WEB_APP_URL`                                              | extension        | dev URLs                                                                                                                                         |

The local Compose inputs are `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `POSTGRES_PORT`, `REDIS_PORT`, `REDIS_TEST_PORT`, `MAILPIT_SMTP_PORT` and `MAILPIT_HTTP_PORT`. Supply the database password privately. Use separate test targets: `DATABASE_URL_TEST` selects `fokuslah_test`, `REDIS_URL_TEST` points at the disposable `redis-test` container (port 6380) and selects database 15, and `MAILPIT_URL_TEST` points to the local Mailpit HTTP API. Both test harnesses flush database 15 before running; never point the test URL at the application Redis. The optional `PLAYWRIGHT_BASE_URL` selects a dedicated loopback web test port.

The example lists tool/test-only switches separately (`OPENAPI_GENERATE`, `E2E_SHORT_TIMERS`, `NEXT_PUBLIC_MONITORING_TEST_SOURCE`, `BCRYPT_COST`). Keep them unset for normal development. See [AI configuration](./ai.md) for provider-specific keys, the timeout and quotas. Leave domain credentials empty until the relevant component is used.

Never commit real secrets; `.env` files are git-ignored (except `*.example`).

### Firebase Web broker (CR-0025 and CR-0026)

The API `FEATURE_FIREBASE_AUTH` and Web build `NEXT_PUBLIC_FEATURE_FIREBASE_AUTH` default off. The optional GitHub proof has separate API `FEATURE_FIREBASE_GITHUB_EMAIL_PROOF` and Web build `NEXT_PUBLIC_FIREBASE_GITHUB_EMAIL_PROOF` gates, also default off. Pin matching project IDs across the build, Web runtime helper and API. Compose maps the canonical public `APP_URL` to `WEB_APP_URL`; include that exact HTTPS origin in API `CORS_ORIGINS`. Use a dedicated Auth service account for the API; keep it separate from FCM and never in public build arguments. Configure Email/Password, Google and GitHub, with the public app host as authorized domain and the exact first-party `/__/auth/handler` callback. The Web runtime proxies only the reserved helper resources to the pinned Firebase project; in the helper CSP, allow only the required Google Identity Toolkit path on `www.googleapis.com`.

Leave the hosted email action URL in place until CR-0029 is qualified. In an approved test project, use Authentication → Templates → Customize action URL and set the exact first-party HTTPS handler, e.g. `https://<app-host>/en/auth/action`. This setting affects all email templates; inventory active modes first. The Web SDK continuation URL is not the email handler, and `/__/auth/handler` remains the separate OAuth callback. Confirm the app host is authorized, test both supported modes and locales, and leave production unchanged until approved. On rollback, restore the hosted handler for new email while retaining the first-party route for previously issued links until they expire. For emulator tests, take the emulator-issued code and open the app's local `/en/auth/action` with its mode and code; never fall back to cloud. Test real provider callbacks and delivered email in the approved environment before enabling any production flag. Verify final purge against a disposable fixture. Existing Mailpit tests never contact Firebase. Keep staging accounts, secrets, and environment-specific files out of release artifacts.

Before enabling public Firebase recovery, verify [email enumeration protection](https://docs.cloud.google.com/identity-platform/docs/admin/email-enumeration-protection) is enabled in the target project. Confirm equivalent public reset responses for existing and missing test addresses in the approved provider environment; identical app copy in the emulator is not evidence that deployed provider responses match. No Console changes are part of CR-0031.

For CR-0046, apply additive migration 0027 before starting the new API; test against a disposable database and validate the published Extension before any authorized rollout. Leave unrelated flags unchanged. A rollback to the old API does not read the new digest; leave the additive column in place and expect shared credentials not to work until the CR-0046 API is restored. Do not undo the migration by deleting credential data.

### Local Firebase Auth Emulator (CR-0028)

With Node 22, pnpm dependencies installed, and local Docker running, run `pnpm dev:auth` from the repository root. This builds the workspace packages, starts disposable local PostgreSQL and Redis, applies the database migrations, and runs the Auth Emulator, Web and API in one terminal. It uses the demo project and does not edit either local env file. Open [local signup](http://localhost:3000/en/register) when Web is ready. Press Enter in the launcher terminal to stop the stack. Test accounts and database contents are not kept. If the terminal was forcibly closed, run `pnpm dev:auth --stop` to remove any leftover launcher containers. Do not expose the development servers through a tunnel. The first run can require downloads.

For the CR-0040 browser smoke, run `node scripts/dev-auth.mjs --smoke-mailbox` (Chromium) or add `--firefox`. The launcher enables the default-off mailbox flags only for that run, starts a disposable [Mailpit inbox](http://127.0.0.1:28025), and uses test-only OAuth replies for fictional accounts. It tears down its processes and containers on completion. This mode does not qualify live Google or GitHub credentials.

The launcher creates a fresh local file-storage directory before starting the API. Readiness checks that this directory is writable, in addition to checking PostgreSQL and Redis.

The mailbox smoke also enables CR-0041's API and Web resume flags for its disposable run. After explicit confirmation, it checks the resumed session's user ID against the original app account. The regular launcher and production example keep the continuation flags off.

To try CR-0042 manually on the disposable stack, set `$env:FOKUSLAH_DEV_EMAIL_SIGN_IN = 'true'` in PowerShell before running `pnpm dev:auth`. That enables only the email-only flow for the local run; it needs no real OAuth credentials to test an already registered emulator account. Use the Mailpit address printed by the launcher and open the link in the requesting browser profile.

CR-0044 removes the standalone Web build input for the optional Login password mode. The CR-0042 rollout flags and the independent hosted first-password setup gate are unchanged.

With that disposable stack running, execute `node --import tsx apps/web/tests/local/auth-emulator-smoke.ts` from the root. The smoke check asserts the two app listener addresses, simulated signup and the dark-mode login and dashboard CTA contrast. It creates a fictional emulator account.

For CR-0031, run `node --import tsx apps/web/tests/local/auth-reset-smoke.ts` with the disposable stack. It tests a fictional signup and opens a fresh reset code on the first-party form in Chromium and Firefox. In a manual test, open `/en/auth/action` on the Web origin printed by the launcher, with the `mode=resetPassword` and `oobCode` from the local emulator. Enter the new password in the form, not in the URL. The raw emulator URL is a debug action, not the Fokuslah! page. Do not save or share the code. No production template, origin, or flag changes are part of this localhost test.

Use the exact Web origin printed by the launcher for reset links and both smoke checks. If it prints `http://127.0.0.1:3000`, set `$env:FOKUSLAH_LOCAL_WEB_URL='http://127.0.0.1:3000'` in the PowerShell test terminal. The default is `http://localhost:3000`; the two hosts do not share the app's auth cookies or origin authorization.

#### Manual setup

Use this option with local PostgreSQL and Redis only. Run the Web and API processes on the host. No Firebase Console project, hosting, service-account credentials, or shared users are needed. Start from a working local checkout using the root `.env` for the API and `apps/web/.env.local` for Web. Use fresh local files or remove any live provider configuration before continuing.

Set these overrides in the root `.env`:

```dotenv
FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099
FIREBASE_AUTH_PROJECT_ID=demo-fokuslah
FEATURE_FIREBASE_AUTH=true
FEATURE_FIREBASE_GITHUB_EMAIL_PROOF=false
```

Leave `FIREBASE_AUTH_SERVICE_ACCOUNT_JSON_BASE64` empty or unset. Set these values in `apps/web/.env.local`:

```dotenv
NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL=http://127.0.0.1:9099
NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-fokuslah
NEXT_PUBLIC_FIREBASE_APP_ID=1:000000000000:web:demo
NEXT_PUBLIC_FIREBASE_API_KEY=demo-api-key
NEXT_PUBLIC_FEATURE_FIREBASE_AUTH=true
NEXT_PUBLIC_FIREBASE_GITHUB_EMAIL_PROOF=false
```

1. In PowerShell at the checkout root, run `docker compose up -d postgres redis` and `pnpm db:migrate` if your local database is not initialized. Never point the local app at a shared database.
2. In a separate PowerShell window at the checkout root, run `npx.cmd firebase-tools@15.38.1 emulators:start --only auth --project demo-fokuslah`. Auth binds only to port 9099 on loopback and the Emulator UI to port 4001. Port 4000 is reserved for the API.
3. Run `pnpm --filter @fokuslah/api dev` and `pnpm --filter @fokuslah/web dev -H 127.0.0.1` in separate windows. Open `http://localhost:3000/en/register`. Use a fictional email; open the verification link printed by the emulator, then return to the app to finish signup. The emulator does not send real email. Sign out and log back in. Use the emulator's local picker for simulated Google and GitHub, not real provider credentials. Social redirect completion needs internet access to the SDK bootstrap scripts at `apis.google.com`; credential exchange stays on loopback.
4. Press Ctrl+C in the emulator and app windows to stop them. Emulator identities are ephemeral by default; Fokuslah! accounts and sessions persist in the local database. Use a fresh local test email after restarting the emulator unless you have preserved its data. Never import production identity data.

## 5. CI/CD (`.github/workflows/`)

| Workflow      | Trigger                      | Steps                                                                                                                                                                                                                   |
| ------------- | ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ci.yml`      | PR, push to `main`/`develop` | install (frozen lockfile) → `pnpm lint` → `pnpm typecheck` → `pnpm format:check` → `pnpm i18n:check` → `pnpm docs:check` → codegen drift check → commit message lint (subject format + `Refs:` trailer, via `tools/ci`) |
| `test.yml`    | PR, push                     | services Postgres/Redis/Mailpit → `pnpm db:migrate` (test DB) → `pnpm test` → `pnpm test:e2e:api` → Playwright (web) with built apps                                                                                    |
| `build.yml`   | PR, push                     | `pnpm build`; extension zips; Android `./gradlew :app:assembleDebug :app:testDebugUnitTest` (JDK 17)                                                                                                                    |
| `release.yml` | tag `v*`                     | build & push Docker images to GHCR, extension zips and Android release AAB as artifacts (signing via repository secrets). Deployment itself is manual via `deploy/README.md`.                                           |

Before v1, CI builds both extension packages and runs Chromium blocking and joint SCREEN lifecycle tests. Require Firefox install/permission/revoke/reconnect QA and store readiness before human release. Gate shared operations by platform: browser enabled + Android enforcement disabled must not allow Android enforcement rules, state delivery, mobile presence or lockdown; Android registration, FCM and Companion Offers are core P1 (CR-0013). Disabled surfaces stay hidden and protected operations return `404 FEATURE_DISABLED`. No flag is enabled by a documentation change.

### P2 Android release gate

Keep the existing Android gate (`FEATURE_ENFORCEMENT`) separate from P1 browser enforcement. The Android gate covers profile APIs/web settings, policy delivery and Android-only signal handlers; a browser-only release grants none of them. M8 adds no server job, mandatory environment variable or third-party origin.

Before the human v2.0.0 release, attach the [M8 test evidence](../standards/testing.md#phase-2-android-companion-evidence), including physical stock/OEM results. Publish a tested maximum notification-redelivery lag and its support envelope, or hold that slice. Document separate PRV-05 clearance for usage and pickup or keep the respective slice unavailable; require a separate approved technical decision for the widget renderer and pickup design before shipping them. Verify store disclosures in en/ms/zh-CN, accessibility, zero-surface operation, account change and no P1 regression. A CR, ADR proposal or emulator run never enables a flag, tags a release or publishes the app.

### P3 planner and calendar release gate

Do not expose timetable import, OCR or stages separately before v3.0.0. At M10-04 verify the single human-controlled `FEATURE_AI_PLANNING` gate covers their UI and protected routes, while the MVP calendar still works with the flag off. Before rollout, obtain separate parser and OCR decisions, supported recurrence/language and resource envelopes, quality evidence from licensed fixtures, and a repeatable offline build of approved binaries/data. Exercise timeout/cancellation under representative VPS load, encrypted-file deletion and no content in logs, backups outside the encrypted object/DB regime, or unexpected network calls. No cloud OCR credentials, client download origin or new flag is introduced here.

## 6. Operations

- Backups: nightly cron on the VPS: `pg_dump` (custom format) + tar of `fokuslah_data` volume → encrypted off-site copy; keep 14 daily, 8 weekly. Restore procedure documented and tested quarterly.
- Migrations run automatically via `migrate` service on deploy; destructive migrations require a manual maintenance window.
- Rollback: redeploy previous image tag (migrations must be backward compatible for one release — expand/contract).

### Release gate: real screen providers

1. Before setting `AI_PROVIDER_RETENTION_VERIFIED=true` or dispatching even an evaluation image, record dated evidence for the exact account, endpoint and model: transient processing on success **and failure**, no training, and coverage of any opted-in tab context. A request option or another provider’s evidence is not proof.
2. Before production, run the [external 30-case evaluation](../../apps/api/tests/ai-eval/README.md) with the verified provider, model and versioned prompt. Record aggregate results and the review decision only; never attach images, prompts, tab context or raw responses. Mock suites test the contract, not accuracy.
3. Changing account, endpoint or model invalidates the prior sign-off. Keep dispatch disabled while evidence is missing; to disable in production, unset provider selection. Never fail over to another recipient. Consent disclosures must identify the actual recipient before sharing.

### Release gate: screen-change worker and enrichment

When the runtime is separately approved, serve pinned worker/loader, model, processor/config, ONNX shards and WASM exclusively from the app origin, with local models enabled and `allowRemoteModels = false` or equivalent. Verify checksums, redistribution rights, CSP, clean-profile cold/warm and absent-asset behavior without a hub/CDN request. Only static assets are cacheable; do not cache user observations. Verify the configured provider's retention terms/settings before enabling enrichment and review browser permission disclosures on both stores.

CR-0021 adds no deployment flag or model. Default production contains no SigLIP evaluation assets; without separate non-image signature clearance, bound scheduling remains heartbeat-only. Browser-only remains governed by its own closed gates.

CR-0033: **FEATURE_FIREBASE_ACCOUNT_LINKING** (API runtime) and **NEXT_PUBLIC_FEATURE_FIREBASE_ACCOUNT_LINKING** (Web build) independently default off and depend on the Firebase Web broker. Turning off link mutations does not remove or skip existing approved-method records. Do not enable on production until live provider acceptance.
