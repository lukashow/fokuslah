---
name: fokuslah-web-feature
description: Use when building or changing Fokuslah! web UI in apps/web (Next.js App Router) — SDK query hooks, feature-slice components, routes, i18n in en/ms/zh-CN, states, accessibility, icons, and tests.
---

# Build a web screen or component

Authority: `docs/architecture/frontend.md`, `docs/standards/frontend.md` (§12 recipe), ADR 0018 (i18n), ADR 0019 (icons/offline).

## Commit sequence (one each, via `fokuslah-commit`)

1. **API hooks** in `apps/web/features/<key>/api/`: key factory `<key>Keys`, `useXxxQuery`/`useXxxMutation` calling `api` from `lib/api-client.ts` only; error handling by `error.code`. Unit-test non-trivial hooks.
2. **Realtime cache updates** (if events exist): handler in `providers/RealtimeProvider` mapping event → `setQueryData`/`invalidateQueries`.
3. **Components** in `features/<key>/components/` (one component per commit): shadcn primitives from `@fokuslah/ui`; Tailwind tokens only; `<Icon name>` only (add registry entries in a separate `feat(ui)` commit); `'use client'` only where needed; `data-testid` where roles are ambiguous; loading/empty/error states.
4. **Route** `app/[locale]/(app)/<route>/page.tsx` (thin server component rendering the container) + route constant in `packages/shared/src/constants/routes.ts` + navigation entry.
5. **Translations**: keys in `messages/en.json`, `ms.json`, `zh-CN.json` (same keys; unknown translations copy English and add to `messages/TODO-translations.md`); `pnpm i18n:check`.
6. **Tests**: Vitest for logic (engines, stores, hooks); Playwright spec `apps/web/tests/e2e/<feature>.spec.ts` for the main flow and ACs; axe scan on key pages.

## Checklist before finishing

- [ ] No direct `fetch` to the API, no server-side fetching of user data.
- [ ] No literal UI strings; dates/times via next-intl/date-fns with the user's timezone (`@date-fns/tz`).
- [ ] Keyboard access, focus states, labels on icon-only buttons, reduced motion respected.
- [ ] No third-party requests (run `no-external-requests.spec.ts` when assets/media/embeds change).
- [ ] Zustand only for stores listed in `architecture/frontend.md` §6.
- [ ] `pnpm --filter @fokuslah/web lint typecheck test` and the relevant Playwright specs pass.
