# M7-05: verify browser blocking settings

Use a fresh PowerShell session in the repo root with the workspace's Node, pnpm dependencies, Playwright **Chromium** browser and local Compose images already installed. Leave the tracked flag defaults and `.env` unchanged. Reserve ports 3317 (web) and 4317 (API). Run each mode in sequence; neither the test database nor Redis DB 15 may be shared with another suite during the run.

### 1. Prepare disposable local services

The [fixture](./fixtures/blocking-owner.ts) verifies synthetic accounts through real Mailpit. The [suite](./blocking-settings.spec.ts) copies real seeded `video-streaming` and `notion` presets. Use the repository test database, not the application database.

```powershell
$ErrorActionPreference = 'Stop'
function CheckExit { if ($LASTEXITCODE -ne 0) { throw "Command failed ($LASTEXITCODE)" } }
function LocalEnv($key) {
  node --env-file=.env -e "process.stdout.write(process.env[process.argv[1]] ?? '')" $key
}
docker compose up -d --wait postgres redis-test mailpit; CheckExit
$env:DATABASE_URL_TEST = LocalEnv DATABASE_URL_TEST
$env:REDIS_URL_TEST = LocalEnv REDIS_URL_TEST
$db = [uri]$env:DATABASE_URL_TEST; $app = [uri](LocalEnv DATABASE_URL)
$redis = [uri]$env:REDIS_URL_TEST
if ($db.Scheme -notin 'postgres','postgresql' -or $db.Host -ne '127.0.0.1' -or
    $db.AbsolutePath -ne '/fokuslah_test' -or $db.Query -or $app.AbsolutePath -eq $db.AbsolutePath -or
    "127.0.0.1:$($db.Port)" -ne (docker compose port postgres 5432)) { throw 'Expected the separate Compose test database' }
if ($redis.Scheme -ne 'redis' -or $redis.Host -ne '127.0.0.1' -or $redis.AbsolutePath -ne '/15' -or
    "127.0.0.1:$($redis.Port)" -ne (docker compose port redis-test 6379)) { throw 'Expected disposable redis-test DB 15' }
$env:PLAYWRIGHT_DATABASE_URL = $db.AbsoluteUri; $env:PLAYWRIGHT_REDIS_URL = $redis.AbsoluteUri
$env:PLAYWRIGHT_MAILPIT_URL = "http://$(docker compose port mailpit 8025)"
$env:PLAYWRIGHT_SMTP_URL = "smtp://$(docker compose port mailpit 1025)"
Invoke-WebRequest "$env:PLAYWRIGHT_MAILPIT_URL/readyz" -UseBasicParsing | Out-Null
pnpm db:migrate:test; CheckExit
pnpm exec turbo run build --filter=@fokuslah/api --env-mode=loose; CheckExit
$previousDb = $env:DATABASE_URL
try {
  $env:DATABASE_URL = $env:PLAYWRIGHT_DATABASE_URL # db:seed reads DATABASE_URL
  $env:ADMIN_EMAIL = 'blocking-qa-admin@example.test'
  $env:ADMIN_PASSWORD = 'Qa1!' + [guid]::NewGuid().ToString('N')
  pnpm db:seed; CheckExit
} finally { $env:DATABASE_URL = $previousDb }
```

### 2. Build and test both configurations

Next embeds public flags at build time. Force a new production build for each mode and keep its flags set while Playwright starts the API and web server. The runner chooses cases from the **same** public browser flag; one run is not evidence for both modes.

```powershell
$env:PLAYWRIGHT_BASE_URL = 'http://127.0.0.1:3317'
$env:PLAYWRIGHT_API_REWRITE = '1'; $env:API_INTERNAL_URL = 'http://127.0.0.1:4317'
$env:NEXT_PUBLIC_REALTIME_URL = $env:API_INTERNAL_URL; $env:NEXT_PUBLIC_E2E_SHORT_TIMERS = '1'
$env:FEATURE_ENFORCEMENT = 'false'; $env:NEXT_PUBLIC_FEATURE_ENFORCEMENT = 'false'
$env:NEXT_TELEMETRY_DISABLED = '1'
foreach ($browser in 'false','true') {
  $env:FEATURE_BROWSER_ENFORCEMENT = $browser; $env:NEXT_PUBLIC_FEATURE_BROWSER_ENFORCEMENT = $browser
  pnpm exec turbo run build --filter=@fokuslah/api --filter=@fokuslah/web --env-mode=loose --force; CheckExit
  if ($browser -eq 'true') {
    pnpm --filter @fokuslah/web exec playwright test tests/e2e/blocking-settings.spec.ts --project=chromium; CheckExit
  } else {
    pnpm --filter @fokuslah/web exec playwright test tests/e2e/users.spec.ts --project=chromium --grep 'M7-05 default off'; CheckExit
  }
}
```

- **Off/off:** the [signed-in owner journey](./users.spec.ts) reuses its real login rather than spending another signup from the suite’s rate limit. Expect one passing case: no settings link or working direct route, no blocking reads, and the signed API request returns `FEATURE_DISABLED`.
- **Browser on / Android off:** expect three passing cases (en/ms/zh-CN), with persisted list edits and flags, unlocks, separate consent/revocation, registration status (not online status), no Android UI or requests, keyboard operation/focus restoration, and WCAG 2 A/AA + 2.1 A/AA axe scans. Browser HTTP goes to its serving origin, except the dedicated first-party Socket.IO transport at 4317; third-party HTTP and WebSockets fail the test.

Playwright stops its servers. Exit the test shell to discard overrides. The harness flushes **only** the verified disposable Redis DB 15; do not reset Postgres, delete volumes, print credentials, or turn on tracing for signed sessions. If Compose services were started solely for this run, stop those services without removing their volumes.
