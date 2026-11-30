# Running the API foundation

From the repository root, install the pinned workspace dependencies with `pnpm install --frozen-lockfile`. Start local PostgreSQL and Redis, set `DATABASE_URL` and `REDIS_URL` to their development URLs, and create the directory named by `FILE_STORAGE_DIR` (default: `fokuslah-data/` in the workspace root). A missing or unwritable storage directory deliberately fails readiness.

```sh
pnpm exec turbo run build --filter=@fokuslah/api
pnpm --filter @fokuslah/api start:prod
```

The default port is 4000. `GET /api/v1/health` tests only the process. `GET /api/v1/health/ready` returns `{"status":"ok"}` after a database query, Redis ping and temporary file write succeed. See [API architecture](../../docs/architecture/api.md) for the HTTP conventions.

## Running the acceptance tests

Provision **dedicated local test instances**. Create a PostgreSQL database named `fokuslah_test` and reserve Redis database **15** for this suite. Set `DATABASE_URL_TEST` and `REDIS_URL_TEST` in the shell; neither falls back to the development connection. Do not point an application or a parallel run at those targets: setup applies tracked migrations and clears the dedicated Redis database. Storage is created in a temporary directory. The Mailpit fixture uses optional `MAILPIT_URL_TEST`; health does not send mail.

```sh
pnpm test:e2e:api
```

After building, `node apps/api/dist/openapi.js` prints the sorted live contract to standard output without credentials, a listener, or running infrastructure. The code-generation work package owns writing generated SDK and contract files.
