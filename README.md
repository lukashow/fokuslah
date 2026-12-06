# Fokuslah!

Fokuslah! is a focus accountability app for individual students and professionals. The foundation currently includes a landing page in English, Malay and Simplified Chinese, a health-checked API, a database schema and generated SDKs. Sign-in, focus sessions and monitoring are planned features, not part of this setup. See [project state](docs/PROJECT_STATE.md) for what is implemented and the [roadmap](docs/ROADMAP.md) for delivery order.

## Run locally

You need **Node 22** (a current 22.x patch), **pnpm 11.22.0** (pinned in [package.json](package.json)), and Docker with Compose v2 or newer. Run the commands from the repository root.

1. Install dependencies: `pnpm install --frozen-lockfile`.
2. **On a fresh checkout**, copy [.env.example](.env.example) to `.env` (`cp .env.example .env` or PowerShell `Copy-Item .env.example .env`). If you already have a private `.env`, reconcile it with the example instead of replacing it.
3. Set `POSTGRES_PASSWORD` to a new random URL-safe value and substitute that same value in **both** database URLs. Set a different private `ADMIN_PASSWORD` before seeding (8–72 characters, at least one letter and one digit, at most 72 UTF-8 bytes). Keep the AI provider set to `mock` and release flags off. Nothing in `NEXT_PUBLIC_*` or `WXT_*` is secret.
4. Start local services, build workspace packages, migrate and seed the development database:

   ```sh
   docker compose up -d --wait
   pnpm exec turbo run build --filter=@fokuslah/api --filter=@fokuslah/web
   node --env-file=.env --run db:migrate
   node --env-file=.env --run db:seed
   ```

5. Start the two host apps. The API reads the private root configuration; Turbo passes only the web app's documented development origins to the web task:

   ```sh
   node --env-file=.env --run dev -- --filter=@fokuslah/api --filter=@fokuslah/web
   ```

Open [the landing page](http://localhost:3000/en), [API readiness](http://localhost:4000/api/v1/health/ready) or [Mailpit](http://localhost:8025). PostgreSQL (5432), Redis (6379), the disposable test Redis (6380), Mailpit SMTP (1025) and the Mailpit UI (8025) are bound to loopback. If you change ports, also update the corresponding URLs. Stop the apps with Ctrl+C and use `docker compose stop` to keep your data.

### Demo account

Create a realistic local account with about a month of activity (tasks, focus sessions, monitoring events, habits, calendar blocks, analytics, notifications and audit history):

```sh
pnpm db:seed-demo you@example.com 'Password123' 'Your Name'
```

The command validates the email, password and display name, then seeds transactionally. The history ends now and starts on the Sunday on or before 29 days ago. Onboarding is left at step `CATEGORY`; add `--complete-onboarding` to finish it. Reusing an email is refused unless you pass `--reset`, which deletes that user and regenerates the demo history. `--now=<ISO date-time with offset>` pins the clock; the generated schedule and metrics repeat for the same email and window, but identifiers and token hashes stay random. The demo seeder is separate from `pnpm db:seed` and is intended for local development only.

**Existing PostgreSQL volume?** Keep its existing credentials; changing `.env` does not change an initialized role's password. A fresh volume creates `fokuslah_test` automatically. For an older volume, run the idempotent initializer once (substitute your configured `POSTGRES_USER` if different):

```sh
docker compose exec -T postgres psql -U fokuslah_user -d postgres -f /docker-entrypoint-initdb.d/01-create-test-db.sql
```

### Local auth or HTTPS development

| Command | When to use it |
| --- | --- |
| `pnpm dev:auth` | Test Web signup, email verification/reset, and simulated Google/GitHub with the loopback Auth Emulator. Docker must be running. The launcher creates a disposable local database and Redis instance and uses no staging or production credentials. Open [local signup](http://localhost:3000/en/register) and the [emulator UI](http://127.0.0.1:4001/auth). Press Enter or Ctrl+C to stop. |
| `node --env-file=.env --run dev:https` | Run the regular local stack with the Web app at [https://localhost:3000](https://localhost:3000/en). Follow the regular local setup above first. Put a locally trusted localhost certificate and key at `apps/web/certificates/localhost.pem` and `apps/web/certificates/localhost-key.pem`, and include `https://localhost:3000` in the API's local `CORS_ORIGINS` and set `WEB_APP_URL` to that origin. The API remains on its local HTTP listener. This command does not start the Auth Emulator; stop it with Ctrl+C. |

If the regular local environment is already loaded in your shell, you can also run the HTTPS script as `pnpm dev:https`.

Run only one of these stacks at a time: they both use ports 3000 and 4000. Keep certificates, private keys, and local configuration out of Git. Neither command enables production Firebase flags.

## Deploy with Docker

[`docker-compose-prod.yaml`](docker-compose-prod.yaml) builds the API and web images from this repository (no pre-built images), starts PostgreSQL and Redis on an internal-only network, applies database migrations, and publishes **exactly two** host ports:

| Host port | Service                                                       |
| --------- | ------------------------------------------------------------- |
| `51245`   | Web app (Next.js) — browser entry point                       |
| `51246`   | API (NestJS) — REST, `/api/v1/health`, and Socket.IO realtime |

The browser loads the app on `51245` and reaches the API through Next's same-origin `/api/*` rewrite; only Socket.IO connects directly to `51246`. Postgres, Redis and the migration job never publish a host port.

**Prerequisites:** Docker Engine with Compose v2.24+ (for `--env-file`), a checkout of this repository, and roughly 4 GB of RAM for the two builds.

1. **Create the environment file.** It is git-ignored and is the only place secrets live:

   ```sh
   cp .env.prod.example .env.prod
   ```

2. **Fill every required value in `.env.prod`.** The template documents each one; the required set is:

   | Variable                                                 | What to put there                                                                                       |
   | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
   | `POSTGRES_PASSWORD`                                      | A URL-safe password: `openssl rand -hex 24` (never base64 — `/` breaks the URL)                         |
   | `JWT_ACCESS_SECRET`                                      | At least 32 bytes: `openssl rand -hex 32`                                                               |
   | `SMTP_URL`, `MAIL_FROM`                                  | Your provider's SMTP credentials and sender address (verification, password reset, notifications)       |
   | `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Generate once with `pnpm --filter @fokuslah/api vapid:generate` (or `npx web-push generate-vapid-keys`) |
   | `FILE_ENCRYPTION_KEYS`                                   | One 32-byte base64 key, version-prefixed: `echo "1:$(openssl rand -base64 32)"`                         |
   | `APP_URL`, `REALTIME_URL`                                | Browser-facing origins; keep the defaults for local use, or set your host/domain                        |
   | `ADMIN_EMAIL`, `ADMIN_PASSWORD`                          | Optional first-run admin account (8–72 characters)                                                      |

   Everything else (AI provider, LiveKit, FCM, feature flags, tuning) is optional and already commented or defaulted in the template. `COOKIE_SECURE` is forced to `true` in production by the compose file.

3. **Build and start the stack** (the first build takes several minutes):

   ```sh
   docker compose --env-file .env.prod -f docker-compose-prod.yaml up -d --build
   ```

4. **Verify it is healthy:**

   ```sh
   docker compose --env-file .env.prod -f docker-compose-prod.yaml ps
   curl -fsS http://localhost:51246/api/v1/health/ready
   ```

   Then open http://localhost:51245/en.

5. **Seed the admin account once (optional, idempotent):**

   ```sh
   docker compose --env-file .env.prod -f docker-compose-prod.yaml --profile tools run --rm seed
   ```

6. **Operate it:**

   ```sh
   # Follow logs
   docker compose --env-file .env.prod -f docker-compose-prod.yaml logs -f api web
   # Apply new code / migrations
   docker compose --env-file .env.prod -f docker-compose-prod.yaml up -d --build
   # Stop containers (keeps data volumes)
   docker compose --env-file .env.prod -f docker-compose-prod.yaml down
   ```

   `docker compose ... down -v` also deletes the database, Redis and encrypted-file volumes — only do that deliberately.

**Important notes**

- **Change `APP_URL`/`REALTIME_URL` before building.** `NEXT_PUBLIC_*` values are baked into the web image; after editing them rebuild at least the web service with `up -d --build web`.
- **TLS and cookies.** Production requires `Secure` cookies, which browsers accept only over HTTPS or on `localhost`. This stack serves plain HTTP, so signing in works on the machine itself; for any other host, terminate TLS in front of both ports (forward WebSocket upgrades for `51246`) and set `APP_URL`/`REALTIME_URL` to the HTTPS origins. Never lower `COOKIE_SECURE` to work around this.
- **Only two ports are exposed.** Do not add host ports for Postgres or Redis; use `docker compose exec postgres psql ...` for maintenance instead.
- **AI stays disabled** unless you deliberately configure a provider in `.env.prod` (see the template and `docs/architecture/ai.md`).
- The production images require repo-root build context, which the compose file supplies; the older [`deploy/docker-compose.prod.yml`](deploy/docker-compose.prod.yml) is the pre-built-image stack with its own Caddy edge for real domains (TLS, routing) — see [`deploy/README.md`](deploy/README.md) and [`docs/architecture/deployment.md`](docs/architecture/deployment.md).

## Run the checks

| Check                                                    | From the repo root                                                                                                  |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Source and docs                                          | `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, `pnpm i18n:check`, `pnpm docs:check`                            |
| Unit tests and production build                          | `pnpm test`, `pnpm build` (web, API, packages, both extension targets and the Android debug APK)                    |
| Generated OpenAPI, TypeScript SDK and Android icon drift | `pnpm generate:check`                                                                                               |
| Migrate isolated test DB; run API integration tests      | `node --env-file=.env --run db:migrate:test`, then `node --env-file=.env --run test:e2e:api`                        |
| Web end-to-end and first-party request checks            | Install Chromium once with `pnpm --filter @fokuslah/web exec playwright install chromium`, then `pnpm test:e2e:web` |
| Browser extension packages                               | `pnpm build:extension:chrome` (Chrome MV3), `pnpm build:extension:firefox` (Firefox MV3)                            |
| Android debug APK                                        | `pnpm android:build`; build, install and launch on the connected adb device with `pnpm android:run`                 |

Automated suites write **only** to `fokuslah_test` and the disposable `redis-test` container (DB **15**); both harnesses clear that database before running. Never point either at application data. GitHub Actions also runs the database integration suite. A green pull request is the M0-08 acceptance criterion; a local pass does not replace it. Browser extension packaging is due at the joint M4/M7 gate and Android jobs at M8. Nothing here publishes or deploys a release.

## Find your way around

- [Web](apps/web/README.md) and [API architecture](docs/architecture/api.md): Next.js host and NestJS server.
- [Database](docs/architecture/database.md) and [API contracts](docs/standards/openapi.md): Drizzle schema, Zod schemas, generated clients and contracts.
- [Deployment and environment contract](docs/architecture/deployment.md): local services, CI and production design are distinct.
- [Contributor guide](DEVELOPER_GUIDELINES.md) and [agent instructions](AGENTS.md): work packages, small commits, review and handoff.
