# Web Frontend Architecture (Next.js + PWA)

> **Authority:** Structure and runtime architecture of `apps/web`. Coding rules: [standards/frontend.md](../standards/frontend.md). Monitoring engine internals: [monitoring.md](./monitoring.md).

## 1. Stack

Next.js 16 (App Router, React 19), TypeScript strict, Tailwind CSS 4, shadcn/ui (primitives in `packages/ui`), Tabler icons via Iconify Tailwind plugin, TanStack Query 5 (server state), Zustand 5 (client state), react-hook-form + `@hookform/resolvers/zod`, next-intl (i18n), Recharts (charts), date-fns v4 + `@date-fns/tz` (`TZDate` for user-timezone math; no `date-fns-tz`, no moment/dayjs), `socket.io-client`, `@fokuslah/sdk` (typed API client), `@mediapipe/tasks-vision`, `qrcode`, `livekit-client` (P4), framer-motion (landing motion only — ADR 0028; transform/opacity only, `MotionConfig reducedMotion="user"` at the marketing root).

## 2. Directory Layout (`apps/web`)

```text
apps/web/
├── app/
│   ├── [locale]/
│   │   ├── layout.tsx                 # html/body, NextIntlClientProvider, AppProviders
│   │   ├── (marketing)/page.tsx       # landing (public, RSC)
│   │   ├── (auth)/login|register|verify-email|forgot-password|reset-password/
│   │   ├── (app)/layout.tsx           # authenticated shell (sidebar, header, AuthGate client component)
│   │   ├── (app)/dashboard|focus|history|tasks|calendar|habits|analytics|notifications|settings/…
│   │   ├── (app)/planner              # P3 (planning projects)
│   │   ├── (app)/rooms|leaderboards|achievements   # P4
│   │   └── (admin)/admin/…            # admin only
│   ├── manifest.ts                    # PWA manifest (replaces public/manifest.json)
│   ├── sw.ts → built to public/sw.js  # service worker (push, offline fallback)
│   └── not-found.tsx, global-error.tsx
├── proxy.ts                           # locale negotiation (next-intl) + auth hint redirects
├── i18n/                              # next-intl routing.ts, request.ts
├── messages/{en,ms,zh-CN}.json        # UI strings
├── features/<domain-key>/             # feature slices (see §4)
├── components/{layout,forms,feedback,shared}/   # app-specific shared components
├── providers/                         # AppProviders: QueryProvider, AuthProvider, RealtimeProvider, ThemeProvider, AmbienceProvider, HabitReminderProvider
├── hooks/                             # cross-feature hooks (use-media-query, use-wake-lock, use-server-clock)
├── lib/                               # api-client.ts (SDK instance), realtime.ts, query-client.ts, env.ts, utils.ts (cn)
├── stores/                            # cross-feature Zustand stores (auth, ui)
├── styles/globals.css                 # imports @fokuslah/ui theme + tailwind
├── public/{models,media,icons,sounds}/ # MediaPipe models + wasm, built-in media, PWA icons, first-party session sound effects
├── media-sources.json                 # licenses for built-in media; pnpm generate:media compiles the seeds
└── tests/{e2e,manual}/                # Playwright specs, manual QA checklists
```

The scaffold `hooks/use-focus-timer.ts` (local countdown store) is replaced by `features/focus-sessions` server-derived timer logic.

## 3. Rendering Strategy

| Area                      | Rendering                                                                         | Data                                                                       |
| ------------------------- | --------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Marketing, auth pages     | Server Components (static where possible)                                         | none / public                                                              |
| Authenticated app `(app)` | Server Component layouts/shells; **data fetched client-side** with TanStack Query | Access token exists only in browser memory, so RSC never fetches user data |

`'use client'` only at the leaf components that need state, effects, browser APIs, or TanStack Query. Pages under `(app)` are thin: a server `page.tsx` renders a feature's client container component.

## 4. Feature Slice Structure

```text
features/<domain-key>/
├── api/              # query keys factory + useXxxQuery / useXxxMutation hooks (call the SDK)
├── components/       # feature UI components (PascalCase exports, kebab-case files)
├── hooks/            # feature hooks (non-API)
├── stores/           # feature Zustand stores (only if needed)
├── engine/           # pure TS logic (attention-monitoring, screen-monitoring, focus timer math)
├── lib/              # feature helpers
├── index.ts          # public exports (only what other features/routes need)
└── *.test.ts(x)      # colocated unit tests
```

Cross-feature imports go through `features/<key>/index.ts` only. Features never import another feature's internals.

## 5. Server State (TanStack Query)

- One `QueryClient` (defaults: `staleTime 30s`, `retry 1` for queries except 4xx, `refetchOnWindowFocus true`).
- Query keys via factories: `focusSessionKeys.active()`, `focusSessionKeys.detail(id)`, `analyticsKeys.overview(date)`.
- Realtime events update or invalidate queries in `RealtimeProvider` (e.g. `session:updated` → `setQueryData(focusSessionKeys.active(), …)`; `session:ended` → invalidate analytics, goals, history).
- Mutations: `onSuccess` set/invalidate affected keys; map `error.code` to toasts via `useApiErrorToast`.

## 6. Client State (Zustand)

| Store                   | Location                               | Contents                                                   |
| ----------------------- | -------------------------------------- | ---------------------------------------------------------- |
| `useAuthStore`          | `stores/auth.ts`                       | access token, expiry, current user id; **never persisted** |
| `useUiStore`            | `stores/ui.ts`                         | sidebar, dialogs                                           |
| `useSessionHostStore`   | `features/focus-sessions/stores`       | host flag, clock offset, open violations queue             |
| `useMonitoringStore`    | `features/attention-monitoring/stores` | engine status, component statuses, fps                     |
| `useScreenMonitorStore` | `features/screen-monitoring/stores`    | capture status, last result, degraded state                |
| `useAmbienceStore`      | `features/ambience/stores`             | playlist, current track, volume, background                |

Server data is never copied into Zustand (use Query cache). Stores persist only UI preferences via `persist` middleware where explicitly listed (`useUiStore`). Exception: `useAmbienceStore` mirrors the selected music/background/volume so the single player and backdrop survive route changes; `UserPreferences.ambience` stays authoritative and the provider re-syncs on every preference update.

`HabitReminderProvider` runs the client-side habit reminder schedule (BR-TLS-09) and tab leader election (BR-TLS-12); it is not a Zustand store. The `habits` feature slice owns the tracker, heatmap, editor and reminder provider.

## 7. API & Realtime Clients

- `lib/api-client.ts`: `export const api = createApiClient({ baseUrl: '/api/v1', getAccessToken, refresh, onAuthFailure })` from `@fokuslah/sdk`. All features call `api.GET('/focus-sessions/active')` etc. inside query hooks. No direct `fetch` to the API anywhere else.
- `lib/realtime.ts`: typed `Socket<ServerToClientEvents, ClientToServerEvents>` created after auth; base URL `NEXT_PUBLIC_REALTIME_URL` (dev: `http://localhost:4000`; prod: same origin).
- Dev rewrites in `next.config.ts`: `/api/:path*` → `${API_INTERNAL_URL}/api/:path*`.

## 8. Auth Flow in the Web App

`AuthProvider` on mount: `POST /api/v1/auth/refresh` → success: set token, fetch `GET /users/me`, connect socket; failure: unauthenticated. `(app)/layout` renders `AuthGate` (client) that redirects to `/login?next=…` when unauthenticated, to `/verify-email/pending` when unverified, to `/onboarding` when onboarding incomplete. `proxy.ts` only redirects obviously signed-out users (no `fk_auth` cookie) away from `(app)` routes to avoid a flash; it never decides authorization. CR-0029 keeps `/[locale]/auth/action` in the isolated auth document root, strips sensitive query values from client history, and provides localized restoration and action statuses.

CR-0031 persists only the validated auth appearance selection in a first-party preference cookie. The isolated auth root resolves explicit Light/Dark on the server. System appearance uses a fixed script with the existing CSP nonce before first paint; it reads only the local color-scheme media query. Signed-in pages remain driven by account preferences.

## 9. i18n

next-intl with `localePrefix: 'always'`, locales `en` (default), `ms`, `zh-CN`. Messages namespaced by feature (`focusSessions.active.pauseButton`). Server Components use `getTranslations`, Client Components `useTranslations`. Dates/numbers via `useFormatter`. Error codes translated from `errors.<CODE>`. Missing keys fail the `pnpm i18n:check` script (compares key sets across locales). See [ADR 0018](../adr/0018-i18n-next-intl.md).

## 10. Styling, Theme, Icons

- Tailwind 4 CSS-first config. Theme tokens (CSS variables for shadcn: `--background`, `--primary`, … plus brand tokens `--focus`, `--break`, `--violation`) defined once in `packages/ui/src/styles/theme.css`; `apps/web/styles/globals.css` imports it.
- Dark mode via `class` strategy controlled by `ThemeProvider` from user preference `theme` (`SYSTEM` follows `prefers-color-scheme`).
- Icons ([ADR 0019](../adr/0019-offline-icons-and-assets.md)): `@plugin "@iconify/tailwind4";` in `packages/ui/src/styles/theme.css` with `@iconify-json/tabler` installed locally. Every icon is declared once in `packages/ui/src/icons/registry.ts` as a literal class (`play: 'icon-[tabler--player-play]'`) and rendered with `<Icon name="play" className="size-5" />` (decorative by default; pass `label` for meaningful icons). App CSS adds `@source "../../../packages/ui/src";` so Tailwind scans the registry. Never write `icon-[…]` classes outside the registry and never build class names dynamically.
- Fonts: `@fontsource-variable/inter` and `@fontsource-variable/plus-jakarta-sans` imported in `globals.css`; heading font stack `"Plus Jakarta Sans Variable", system-ui, "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif`, and body font stack `"Inter Variable", system-ui, "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif`.
- **No third-party client requests:** all assets (icons, fonts, models, media) are served from the app origin. The only allowed third-party request is the user-selected YouTube background iframe (`www.youtube-nocookie.com`), loaded only after the user sets one.

## 11. PWA

- `app/manifest.ts` (name, icons 192/512/maskable, `display: standalone`, theme colors).
- Service worker (hand-written, bundled with esbuild via `pnpm --filter @fokuslah/web build:sw`): handles `push`, `notificationclick`, precaches the offline fallback page, static assets under `/_next/static`, `/models/*` (MediaPipe) and `/sounds/*` (session effects) with cache-first. **Never caches `/api/*` responses.**
- Monitoring worker: `features/attention-monitoring/worker/*.ts` bundled by esbuild into one classic IIFE script under `public/` (`pnpm --filter @fokuslah/web build:workers`, run before `next build` and `next dev`); the same step copies `@mediapipe/tasks-vision/wasm/*` and `vision_bundle.js` into `public/models/` (architecture/monitoring.md §1; verified in M3-01).
- Update flow: new SW waits; the app shows an "Update available — reload" banner that posts `SKIP_WAITING` only on user action and is hidden during an active session. Browser push permission and PWA install are offered from `/settings/preferences` (FR-NTF-03).

## 12. Security Headers

- **CSP** is set in `proxy.ts` with a per-request nonce (Next.js documented nonce pattern):
  `default-src 'self'; script-src 'self' 'nonce-<nonce>' 'strict-dynamic' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; worker-src 'self' blob:; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self'; connect-src 'self' <NEXT_PUBLIC_REALTIME_URL origin incl. ws(s)> <NEXT_PUBLIC_LIVEKIT_URL>; frame-src https://www.youtube-nocookie.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`.
- Static headers in `next.config.ts` `headers()`: `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(self), microphone=(self), display-capture=(self), geolocation=()`, `X-Content-Type-Options: nosniff`, `Strict-Transport-Security` (production only).

## 13. Environment Variables (web)

| Variable                   | Exposure    | Purpose                                                        |
| -------------------------- | ----------- | -------------------------------------------------------------- |
| `NEXT_PUBLIC_APP_URL`      | public      | Absolute app URL (QR links)                                    |
| `NEXT_PUBLIC_REALTIME_URL` | public      | Socket.IO origin                                               |
| `NEXT_PUBLIC_LIVEKIT_URL`  | public      | P4                                                             |
| `NEXT_PUBLIC_FEATURE_*`    | public      | Feature flags (e.g. `NEXT_PUBLIC_FEATURE_BROWSER_ENFORCEMENT`) |
| `NEXT_PUBLIC_ENABLE_DEBUG` | public      | Debug panels (false in prod)                                   |
| `API_INTERNAL_URL`         | server only | Rewrite target                                                 |

All env access goes through `lib/env.ts` (Zod-validated). Secrets never use the `NEXT_PUBLIC_` prefix.

**SCREEN controls:** Session page and interactive Mini/PiP share the host's visual pause state. Use one accessible, localized toggle, retain focus and announce its changed state. The shortcut is scoped to the focused session surface, not global. Keep a page control when interactive PiP is unavailable (FR-SCR-17).

The SCREEN picker treats cancellation as a retryable status and real capture failures as alerts. The summary uses the existing SDK history hook; format checked times and map shared verdict/category/reason codes using next-intl in all three locales. Successful empty history renders no card.

CR-0034: `/settings/account` is the first-party Web profile, sign-in method overview and Privacy & Data page. `/settings/privacy` remains a localized compatibility redirect. Provider code stays on isolated auth documents.

CR-0035: Account uses bordered controls; link initiation opens its specific target in the isolated auth document. Avatar preview uses a same-origin authorized file and a temporary browser object URL; no provider photo imports.

**CR-0051:** Focus setup reads webcam permission and video-device presence without acquiring a stream. The draft selection remains separate from consent, capture and persisted blocking rules.
