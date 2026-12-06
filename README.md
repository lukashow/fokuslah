<h1 align="center">Fokuslah!</h1>

<div align="center">
<img src="public/logo.png" alt="Fokuslah! logo" width="200" align="center" />
</div>

<img src="public/cover.jpg" alt="Fokuslah! cover" width="100%" />

<div align="center">

![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Next.js 16](https://img.shields.io/badge/Next.js%2016-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)
![React 19](https://img.shields.io/badge/React%2019-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![Node.js 22](https://img.shields.io/badge/Node.js%2022-5FA04E?style=for-the-badge&logo=nodedotjs&logoColor=white)
![NestJS 11](https://img.shields.io/badge/NestJS%2011-E0234E?style=for-the-badge&logo=nestjs&logoColor=white)
![Zod 4](https://img.shields.io/badge/Zod%204-3E67B1?style=for-the-badge&logo=zod&logoColor=white)
![Tailwind CSS 4](https://img.shields.io/badge/Tailwind%20CSS%204-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)
![PostgreSQL 16](https://img.shields.io/badge/PostgreSQL%2016-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)
![Redis 7](https://img.shields.io/badge/Redis%207-FF4438?style=for-the-badge&logo=redis&logoColor=white)
![Drizzle ORM](https://img.shields.io/badge/Drizzle%20ORM-C5F74F?style=for-the-badge&logo=drizzle&logoColor=black)
![Socket.IO](https://img.shields.io/badge/Socket.IO-010101?style=for-the-badge&logo=socketdotio&logoColor=white)
![BullMQ](https://img.shields.io/badge/BullMQ-DC382D?style=for-the-badge)
![Turborepo](https://img.shields.io/badge/Turborepo-EF4444?style=for-the-badge&logo=turborepo&logoColor=white)
![pnpm 11](https://img.shields.io/badge/pnpm%2011-F69220?style=for-the-badge&logo=pnpm&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white)
![Kotlin 2](https://img.shields.io/badge/Kotlin%202-7F52FF?style=for-the-badge&logo=kotlin&logoColor=white)
![Jetpack Compose](https://img.shields.io/badge/Jetpack%20Compose-4285F4?style=for-the-badge&logo=jetpackcompose&logoColor=white)
![Chrome and Firefox MV3 extension](https://img.shields.io/badge/extension-Chrome%20%26%20Firefox%20MV3-4285F4?style=for-the-badge&logo=googlechrome&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-6E9F18?style=for-the-badge&logo=vitest&logoColor=white)
![Playwright](https://img.shields.io/badge/Playwright-2EAD33?style=for-the-badge)
![GitHub Actions](https://img.shields.io/badge/GitHub%20Actions-2088FF?style=for-the-badge&logo=githubactions&logoColor=white)

</div>

<p align="center">
Fokuslah! is a focus accountability app for individual students and professionals. The foundation currently includes a landing page in English, Malay and Simplified Chinese, a health-checked API, a database schema and generated SDKs.

</p>

> [!TIP]
>
> ### Looking For Demo Link?
>
> Here is a [demo link](https://fokuslah.lukas.how/en) for the Fokuslah! app. You can register your own account and explore the app. The demo account is reset every 24 hours, so you can try it out without worrying about your data. 
> 
> Alternatively, if you want to run the app locally, please follow the instructions below.

> [!NOTE]
> ### Contribute to this project?
> 
> See [project state](docs/PROJECT_STATE.md) for what is implemented and the [roadmap](docs/ROADMAP.md) for delivery order.
>
> Due to limited time, this is the standard implementation of the project. More extended features will be shipped in near future.

# Features

- Focus sessions with Pomodoro timer, task panel, and real-time monitoring
- Task management with AI-assisted planning and context-aware suggestions
- Habit tracking and analytics
- Calendar integration and notifications

# Installation

## Run locally

> If you are a newcomer, build the project with Docker is recommended. Please head to the [Deploy with Docker](#deploy-with-docker) section below. If you are a contributor, you can run the project locally without Docker.

This setup assume that you have **Node 22.x**, **pnpm 11.22.0**, and Docker with Compose v2 or newer. Run the commands from the repository root.

1. Install dependencies: 

```sh
pnpm install --frozen-lockfile
```

2. Copy `.env.example` to `.env` and fill in the required values. 

```sh
cp .env.example .env
```

3. Fill in the required values in `.env`. The template documents each one.

4. Start local services, build workspace packages, migrate and seed the development database:

```sh
docker compose up -d --wait
pnpm exec turbo run build --filter=@fokuslah/api --filter=@fokuslah/web
node --env-file=.env --run db:migrate
node --env-file=.env --run db:seed
```

5. Start the two host apps:

```sh
pnpm dev # Easier

# Alternatively, for nerds:

node --env-file=.env --run dev -- --filter=@fokuslah/api --filter=@fokuslah/web
```

You can now access your web app at the following URLs:
- [Landing page: http://localhost:3000/en](http://localhost:3000/en)
- [API healthcheck: http://localhost:4000/api/v1/health/ready](http://localhost:4000/api/v1/health/ready)
- [Mailpit UI: http://localhost:8025](http://localhost:8025) (development only)

## Create a Demo account

If you are just onboarding somewhere, this could be very helpful for you to explore the app with a realistic account.

Create a realistic local account with about a month of activity (tasks, focus sessions, monitoring events, habits, calendar blocks, analytics, notifications and audit history):

```sh
pnpm db:seed-demo you@example.com 'Password123' 'Your Name'
```

## Local auth or HTTPS development

| Command |Usage |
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

**Prerequisites:**
- Docker Engine with Compose v2.24+ (for `--env-file`);
- a `master` checkout of this repository (where you are, when you clone this repository);
- 50 GB of free disk space for the Docker images, Postgres and Redis volumes, and build caches;
- 2 cores of CPU/vCPU for the two builds (4 cores recommended for faster builds);
- roughly 4 GB of RAM for the two builds.

> Our production server with 4 GB RAM and 2 cores takes 700 seconds to build the stack entirely, and can run the stack with a few dozen concurrent users without issues. For more, scale vertically or horizontally.


1. **Create the environment file.** 

   ```sh
   cp .env.prod.example .env.prod
   ```

2. **Fill every required value in `.env.prod`.**:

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

3. **Build and start the stack**:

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

### Running commands after the stack is up

#### View running containers
```sh
docker compose --env-file .env.prod -f docker-compose-prod.yaml ps
```

#### Seed the database (idempotent)
```sh
docker compose --env-file .env.prod -f docker-compose-prod.yaml --profile tools run --rm seed
```

#### Seed a demo account (idempotent)
```sh
docker compose --env-file .env.prod -f docker-compose-prod.yaml --profile tools run --rm seed-demo yourname@mail.com
```

#### Access logs
```sh
docker compose --env-file .env.prod -f docker-compose-prod.yaml logs -f api web
```

#### Apply new code / migrations
```sh
docker compose --env-file .env.prod -f docker-compose-prod.yaml up -d --build
```

#### Stop containers (keeps data volumes)
```sh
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
