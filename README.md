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

**Existing PostgreSQL volume?** Keep its existing credentials; changing `.env` does not change an initialized role's password. A fresh volume creates `fokuslah_test` automatically. For an older volume, run the idempotent initializer once (substitute your configured `POSTGRES_USER` if different):

```sh
docker compose exec -T postgres psql -U fokuslah_user -d postgres -f /docker-entrypoint-initdb.d/01-create-test-db.sql
```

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
