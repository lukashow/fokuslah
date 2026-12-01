# Frontend Engineering Standards (Web, Extension UI)

> Applies to `apps/web`, `apps/extension` UI code, and `packages/ui`. Architecture: [architecture/frontend.md](../architecture/frontend.md). Keywords MUST / MUST NOT / SHOULD are normative.

## 1. Component Placement

| Kind                                                                            | Location                                                                                  |
| ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| shadcn/ui primitives (Button, Dialog, Input, …)                                 | `packages/ui/src/components/ui/` (added with the shadcn CLI configured for `packages/ui`) |
| Shared presentational components used by web **and** extension                  | `packages/ui/src/components/`                                                             |
| App-wide layout pieces (sidebar, header, page shell)                            | `apps/web/components/layout/`                                                             |
| Generic form building blocks (FormField wrapper, DurationInput, TimezoneSelect) | `apps/web/components/forms/`                                                              |
| Feedback (EmptyState, ErrorState, LoadingSkeleton, Toaster wrapper)             | `apps/web/components/feedback/`                                                           |
| Other cross-feature components (Timer display, GoalRing)                        | `apps/web/components/shared/`                                                             |
| Feature-specific components                                                     | `apps/web/features/<key>/components/`                                                     |

Rules: `packages/ui` MUST NOT import from apps, `@fokuslah/sdk`, or `@fokuslah/schemas`. Feature code MUST NOT import from another feature's internals (only its `index.ts`). Do not create a competing component when a shadcn primitive exists — extend via variants (`cva`).

## 2. Server vs Client Components

- Default to Server Components. Add `'use client'` only to the smallest component needing state, effects, event handlers, browser APIs, TanStack Query, Zustand, or next-intl client hooks.
- Authenticated data is fetched on the client (access token is in memory). Server Components MUST NOT call the API with user credentials.
- Pages (`page.tsx`) stay thin: metadata + layout + one feature container.

## 3. Data Fetching

- All API calls go through `api` from `lib/api-client.ts` (typed SDK). Direct `fetch` to the API is forbidden.
- Every query/mutation lives in `features/<key>/api/` as a hook: `useActiveFocusSession()`, `usePauseFocusSession()`.
- Query keys come from a factory per feature (`<key>Keys`); never inline arrays.
- Handle errors by `error.code` (typed from the SDK error schema). Display with `useApiErrorToast()` mapping to `errors.<CODE>` i18n keys; fall back to `errors.GENERIC`.
- Realtime events update the cache in `RealtimeProvider`; components never subscribe to the socket directly except features that produce events (session host, monitoring).

## 4. State

- Server state: TanStack Query only. Global client state: Zustand stores listed in architecture/frontend.md §6. Local UI state: `useState`/`useReducer`.
- Adding a new global store requires it to be listed in architecture/frontend.md.
- Never store tokens in `localStorage`/`sessionStorage` (no exceptions in P1; the browser companion backup plan would keep its token in `sessionStorage`, see architecture/auth.md).

## 5. Forms

- `react-hook-form` + `zodResolver(Schema)` using schemas from `@fokuslah/schemas` (the same ones the API validates). Do not write parallel client-only validation.
- Server validation errors (`VALIDATION_FAILED` details) are mapped back to fields with `setError`.
- Submit buttons show pending state and are disabled while submitting.

## 6. Required UI States

Every data-driven view MUST implement: loading (skeleton), empty (with call to action), error (message + retry), success. Long operations (AI jobs) show progress. Offline: global banner from `navigator.onLine` + socket status.

## 7. Styling

- Tailwind utility classes; compose with `cn()`. No CSS modules, styled-components, or inline style objects (except dynamic values like progress widths).
- Colors only via theme tokens (`bg-primary`, `text-muted-foreground`, `bg-focus`), never raw hex in components.
- Icons: only `<Icon name="…" />` from `@fokuslah/ui`. To add an icon, add one entry `name: 'icon-[tabler--<tabler-name>]'` to `packages/ui/src/icons/registry.ts` (find names at icon-sets.iconify.design/tabler, browsing is fine; the app never fetches from it). Icon-only buttons need `aria-label`. If the Android app uses the icon, run `pnpm generate:icons`.
- Never import `@iconify/react`, `iconify-icon`, `lucide-react`, `@tabler/icons-react`, `react-icons`, or `next/font/google`, and never reference CDN URLs (ESLint enforced). After adding a shadcn component, replace its Lucide icons with `<Icon />`.
- Responsive: mobile-first; the dashboard MUST work at 360 px width.

## 8. Accessibility (WCAG 2.1 AA)

- Semantic elements first; shadcn/Radix primitives for dialogs, menus, tabs.
- All interactive elements keyboard reachable with visible focus ring.
- Color contrast ≥ 4.5:1 for text; do not convey state by color alone (timer phases also show text/icons).
- Respect `prefers-reduced-motion` (backgrounds, animations, overlays).
- Charts include a visually hidden data table.
- Playwright tests run `@axe-core/playwright` on key pages (dashboard, active session, settings) with zero serious/critical violations.

## 9. i18n

- No user-visible string literals in components; use `t('namespace.key')`. ESLint rule (`i18next/no-literal-string` configured for JSX text) enforces this in `apps/web` and `apps/extension`.
- New keys MUST be added to all three locale files in the same change (`pnpm i18n:check`). If a translation is unknown, copy the English text and add the key to `messages/TODO-translations.md`.
- Dates/times/numbers formatted with next-intl formatter or date-fns with the matching locale; durations with the shared `formatDuration` helper.

## 10. Performance

- Code-split heavy client modules with `next/dynamic` (MediaPipe controller, Recharts, LiveKit).
- Images via `next/image`; media assets lazy-loaded.
- No new runtime dependency > 50 kB gzip without approval in the PR description.

## 11. Testing Hooks

- Interactive elements used by Playwright get stable `data-testid` attributes (kebab-case, e.g. `session-pause-button`) when role/name selectors are ambiguous.
- Components are tested with Vitest + Testing Library when they contain logic; pure presentational components need no unit test.

## 12. Recipe — Add a Web Feature Screen

1. Read the feature spec UI section and API table.
2. Ensure SDK types are current (`pnpm generate`).
3. Add query/mutation hooks in `features/<key>/api/` (+ key factory).
4. Build components in `features/<key>/components/` using `@fokuslah/ui` primitives.
5. Add the route `app/[locale]/(app)/<route>/page.tsx` rendering the container; add the route constant to `packages/shared/src/constants/routes.ts` and navigation entry if needed.
6. Add i18n keys to `messages/{en,ms,zh-CN}.json`.
7. Implement loading/empty/error states; add `data-testid`s.
8. Unit tests for logic; Playwright spec for the main flow in `apps/web/tests/e2e/<key>.spec.ts`.
