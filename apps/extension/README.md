# Fokuslah! browser companion

Build from the workspace root with Node and pnpm versions pinned by the repository:

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm --filter @fokuslah/extension build:firefox
pnpm --filter @fokuslah/extension test:packages
```

Load the unpacked Chrome MV3 or temporary Firefox MV3 package described by the [Firefox checklist](tests/manual/firefox-checklist.md). Set `WXT_API_URL`, `WXT_REALTIME_URL` and `WXT_WEB_APP_URL` in the build environment for the deployment. Defaults target local development; remote endpoints require HTTPS. Allow the exact installed extension origin at the API. Do not enable either enforcement flag to build or install the extension.

## Acceptance tests

```sh
pnpm --filter @fokuslah/extension test
pnpm db:migrate:test
pnpm test:e2e:extension
```

The Chromium test starts a loopback Nest server. It needs the dedicated local test Postgres database (`DATABASE_URL_TEST` ending in `/fokuslah_test`), test Redis (`REDIS_URL_TEST`, the disposable instance on port 6380, DB 15), Mailpit on ports 1025/8025, OpenSSL on PATH and the pinned Playwright Chromium installation. Real external websites are never contacted: local HTTPS destinations simulate the relevant domains. The browser flag is enabled only in the disposable API child process; the Android flag remains off.

## Privacy and delivery boundary

DNR handles navigation locally, even without nudge permissions. Installing or signing into the extension does not opt anyone into injection. The optional grants and disclosure are specified in the [extension architecture](../../docs/architecture/extension.md). This WP provides a presenter, not an episode detector. Without trusted current eligibility the extension sends no intercepted domain and injects nothing; it does not infer eligibility from a URL or from a DNR hit. M7-04 owns live binding and confirmed tab episodes. Its controlled QA fixture is separate from the shipped package.
