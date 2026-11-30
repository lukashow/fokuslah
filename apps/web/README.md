# Web foundation

The public landing page is available at `/en`, `/ms`, and `/zh-CN`. Visiting `/` negotiates the locale. The language links do not require an account. The app shell is in place for future features; the public site does not present a mock sign-in, fetch a user profile, or open a socket.

## Run and verify

From the workspace root, install with `pnpm install --frozen-lockfile`. For a production preview:

```sh
pnpm exec turbo run build --filter=@fokuslah/web
pnpm --filter @fokuslah/web start
```

Open [the English landing page](http://localhost:3000/en). The build also bundles `app/sw.ts` to `public/sw.js`. This first worker does not cache navigations, API responses or user data; push and offline fallback are later work.

- `pnpm i18n:check` compares message keys in the three catalogs.
- `pnpm --filter @fokuslah/web test` runs the web unit tests.
- `pnpm --filter @fokuslah/web exec playwright install chromium` installs the matching browser if it is not already cached.
- `pnpm test:e2e:web` builds the real Next and API apps, then runs the Chromium smoke, accessibility, CSP, PWA and first-party-network checks. It uses dedicated loopback ports (web 3317; API liveness 4317). No database, account or camera is needed. Set `PLAYWRIGHT_BASE_URL` to another dedicated `http://127.0.0.1:<port>` for the web server if needed.

See the [frontend architecture](../../docs/architecture/frontend.md) for provider ownership, environment variables and the scope of subsequent milestones.
