# Browser Extension Architecture

> **Authority:** Structure and behavior of `apps/extension`. Decision: [ADR 0012](../adr/0012-extension-wxt.md). Features: [enforcement.md](../features/enforcement.md), [screen-monitoring.md](../features/screen-monitoring.md) FR-SCR-08.

## 1. Stack

WXT (Vite-based) with React 19, Tailwind 4 + `@fokuslah/ui` (icons via the same registry and `@iconify/tailwind4`, ADR 0019 — MV3 forbids remote code anyway), TypeScript strict, `@fokuslah/sdk` (API client), `socket.io-client`, `@fokuslah/schemas` / `@fokuslah/contracts` (types/validation), `webextension-polyfill` via WXT's `browser` global. Targets: Chrome (MV3) and Firefox (MV3), built separately: `pnpm --filter @fokuslah/extension build` (chrome) and `build:firefox`; zips via `wxt zip`.

## 2. Layout (`apps/extension`)

```text
apps/extension/
├── wxt.config.ts                 # srcDir: 'src', manifest(), per-browser overrides, permissions
├── src/
│   ├── entrypoints/
│   │   ├── nudge.content.ts      # opt-in top-frame presentation only; no scraping or tokens
│   │   ├── background.ts         # service worker (Chrome) / event page (Firefox)
│   │   ├── popup/                # index.html + main.tsx + App.tsx
│   │   ├── options/              # index.html + main.tsx (login state, permissions status, link to web settings)
│   │   └── blocked/              # unlisted page: index.html + main.tsx (blocked screen)
│   ├── shared/
│   │   ├── api.ts                # SDK client with token storage + refresh
│   │   ├── auth-storage.ts       # tokens in storage.local/session
│   │   ├── realtime.ts           # socket lifecycle in background
│   │   ├── enforcement/
│   │   │   ├── rules.ts          # pure: EnforcementState → DNR rules (unit-tested)
│   │   │   └── apply.ts          # updateDynamicRules diffing
│   │   ├── tab-signals.ts        # active-tab domain tracking (P1)
│   │   ├── intercepts.ts         # batching + dedupe
│   │   └── messages.ts           # Zod schemas for popup/options ↔ background runtime messages
│   └── assets/                   # icons (16/32/48/128), CSS entry
├── public/_locales/{en,ms,zh_CN}/messages.json   # manifest strings
└── tests/                        # Vitest unit tests; e2e Playwright in apps/extension/tests/e2e
```

Only the restricted WXT entrypoint for FR-ENF-13 is permitted. Gate eligibility before injection, not merely before rendering. Verify top frame, active tab, current binding, consent/preference and granted permissions; isolate fixed UI from page markup. Remove listeners and banner on navigation, revoke, disconnect or completion. The scaffold `src/content`, `manifest.json`, and tsc build are removed.

## 3. Manifest & Permissions

| Item                       | Value                                                | Reason                                                                                                |
| -------------------------- | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `permissions`              | `storage`, `alarms`, `declarativeNetRequest`, `tabs` | persist state; periodic resync; blocking; active-tab domain (P1)                                      |
| `host_permissions`         | `<all_urls>`                                         | DNR redirect to the blocked page on any site; on Firefox requested at runtime from options/onboarding |
| `web_accessible_resources` | `blocked.html` for `<all_urls>`                      | redirect target                                                                                       |
| `background`               | Chrome: `service_worker`; Firefox: `scripts` (WXT)   |                                                                                                       |
| CSP                        | WXT default MV3 (no remote code)                     |                                                                                                       |

Before M7-03 choose and test an opt-in injection mechanism on both browsers that checks eligibility **before code enters the page**. A static all-pages script that merely hides a banner does not qualify. The permission table does not grant new permissions: if dynamic injection needs an additional permission, seek approval and document the exact optional grant, disclosure and denial behavior before implementation.

**M7-03 approved optional grants:** Only an explicit nudge opt-in in Options requests `scripting` and `webNavigation` together, separately from baseline host access. Disclose that the extension verifies the current top-level document and shows a fixed, dismissible message; it does not read page contents. A denied or revoked grant leaves normal blocking and settings usable. Target only the verified document ID, never a tab/frame fallback. Missing browser support, missing host binding, unknown eligibility or stale evidence means no injection. M7-04 supplies confirmed episode and binding evidence; M7-03 does not infer it from a blocked navigation.

No `notifications`, `cookies`, `history`, `webRequest` permissions.

## 4. Background Lifecycle

1. On install/startup: load tokens → if logged in: refresh access token, `POST /devices` (idempotent), `GET /enforcement/state` → apply → connect socket.
2. Socket events: `enforcement:state` → apply (if `version` newer) → `enforcement:ack`; `session:updated` → cache for popup; `notification:created` → badge count.
3. MV3 service worker suspension: keep the socket alive with a 20 s ping while a SCREEN session is bound or a focus lock is active; `alarms` every 1 min: if socket disconnected → reconnect, revalidate readiness for any bound SCREEN session without resuming its timer, and fetch blocking state via `GET /enforcement/state`; if `validUntil` passed → clear rules (BR-ENF-09).
4. DNR rules persist across worker restarts (dynamic rules); state copy stored in `storage.local` to recompute after restarts.
5. Tab signals (P1): `tabs.onActivated` / `tabs.onUpdated (status complete)` → extract registrable domain locally → emit `extension:active-tab` only on domain change during a consented SCREEN focus interval on the bound installation. Filter sensitive/private or unknown eligibility before extracting or emitting a domain. Never send tab evidence solely because local blocking is enabled.

The authenticated installation advertises permission, ownership and rule readiness separately from the latest enforcement acknowledgment. The server binds readiness to the current host and processes last-socket loss per BR-SCR-11; another installation or stale acknowledgment cannot clear the pause.

## 5. Popup (React)

Logged out: login form + link to register on web. Logged in: session status (phase, remaining from `session:updated` and server clock offset), pause/resume/stop buttons, enforcement status (focus lock, daily lock, unlock countdown), today's productive time vs daily goal, open web app button, logout.

## 6. Security

- Tokens never leave background/popup/options; the blocked page receives only the domain via query string and reads display data via runtime messages.
- All runtime messages validated with Zod (`shared/messages.ts`); messages from other extensions/pages are ignored (`sender.id === browser.runtime.id`).
- The normal tab event is domain-only. Report excluded/unknown eligibility transiently to the bound host without page identity, even with enrichment off. Never infer safe from missing private-window access. Build any enriched reply on demand in the privileged background using BR-SCR-13; no title/body/URL scraping in nudge scripts. Match tab generation and captured surface or omit context, including stale SPA navigation. Use audited title templates and finite length bounds (80 characters after redaction is an evaluation candidate, not a substitute for redaction). No collection on cache hits; no extension storage for context.

## 7. Configuration

Build-time env via WXT (`import.meta.env`): `WXT_API_URL`, `WXT_REALTIME_URL`, `WXT_WEB_APP_URL`. Values are injected per build target (dev/prod).

## 8. Testing

- Unit (Vitest): `rules.ts`, domain extraction, intercept dedupe, message schemas.
- E2E (Playwright, Chromium): launch persistent context with the built extension (`--load-extension`), log in, start a session via API, assert blocking/unblocking (AC-ENF-02…04).
- Firefox: manual checklist `apps/extension/tests/manual/firefox-checklist.md` (web-ext run).
