# Web UI migration — supplied reference (`WEB_TEMP`)

The design supplied in `apps/web/WEB_TEMP/` is a visual and interaction reference, not a
runtime dependency. The directory is git-ignored; this note records what was ported,
what was rebuilt, and what was deliberately left behind.

## Foundation

| Reference                                  | Where it now lives                                                                                                                                                                  |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `styles/tokens.css` (palette, radii, font) | `styles/globals.css` → `@theme inline` tokens (`bg-lavender`, `bg-sky`, `bg-sage`, `bg-peach`, `bg-ink`, `rounded-card`, `rounded-panel`, `rounded-tile`, `rounded-control`)        |
| `styles/themes.css` (aura backgrounds)     | `styles/globals.css` utilities: `bg-aura-light`, `bg-aura-dark`, `bg-aurora-wave`, `bg-minimal-mist`                                                                                |
| `styles/animations.css`                    | `animate-float` (disabled under `prefers-reduced-motion`)                                                                                                                           |
| Plus Jakarta Sans                          | Already self-hosted (`@fontsource-variable/plus-jakarta-sans`); now the primary `--font-sans` **without** the Google Fonts import, keeping the no-third-party-request rule (PRV-09) |
| `components/ui/{Button,Card,Badge}`        | `components/design/{pill-button,surface,badge}.tsx` — one shared recipe, no per-screen class duplication                                                                            |

## Migrated screens (real data preserved)

- **App shell** — `components/layout/{app-shell,app-header,sidebar-rail,nav}.tsx`: floating pill
  navigation, icon rail, theme toggle, account pill and sign-out. Navigation targets are the real
  `APP_ROUTES`; the notification panel is an honest empty state until M6-04.
- **Auth** — `app/[locale]/(auth)/layout.tsx` plus `features/auth/auth-illustration.tsx` and
  `auth-top-bar.tsx`: split form/illustration layout, eyebrow labels and underline fields. All
  existing auth mutations, error-code mapping, token handling and redirects are unchanged.
- **Dashboard** — `features/analytics/components/dashboard-view.tsx`: bento layout with real goal
  rings, active-session banner, today's sessions and last session. Preset cards link to the real
  `/focus` and `/tasks` routes instead of starting fake timers.
- **Analytics** — `features/analytics/components/*`: pastel summary tiles, pill period switcher and
  chart/heatmap/insight surfaces. Charts keep their hidden-table fallbacks.
- **Tasks** — `features/tasks/task-list.tsx`: same quick-add, filters, debounced search, detail panel
  and drag reordering, restyled as a bento card.
- **Focus sessions** — setup form, live session, task panel, summary and history: same server-driven
  timer, host recovery, shortcuts and mutations, restyled controls and metrics.
- **Preferences / onboarding** — same profile/preference/onboarding mutations and the exact
  accessible labels the e2e suite uses; restyled as design surfaces.

## Deliberately not migrated (reference only)

These reference features have no matching backend or belong to later phases. They stay in
`WEB_TEMP/` and are **not** wired into the app:

- `features/vision`, `features/calibration`, `features/screen-guard` — attention monitoring is
  M3/M8; migrating the UI would imply camera/screen capture that does not exist yet (and must obey
  PRV-01…09 when it does).
- `features/ambient`, `features/habits`, `features/hydration`, `features/todos`, `calendar` —
  productivity extras are M5/M6.
- `features/auth` demo social buttons and instant demo sign-in — no such providers exist; only the
  real email/password flows were kept.
- Demo stores, `localStorage` preferences, notification audio and fake analytics data — the server
  document and TanStack Query are the source of truth in the real app.
- `AnalyticsPage`'s static demo figures — replaced by the real analytics queries.

When one of those phases ships, reuse the visual patterns above rather than importing the
reference modules directly.
