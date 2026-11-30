# ADR 0019: Offline Tabler Icons and No Third-Party Client Requests

## Context

The stack requires Tabler icons via Iconify. The default Iconify React component (`@iconify/react`) downloads icon data from `api.iconify.design` at runtime, which leaks requests to a third party, breaks offline/PWA usage, and conflicts with a strict CSP. The product requires that clients make no third-party requests except for content the user explicitly chooses (a YouTube background). Fonts, ML models, and media have the same concern. Android also needs the same Tabler icons.

## Decision

1. **Web and extension:** use `@iconify/tailwind4` with the locally installed `@iconify-json/tabler` set. Icons are written as dynamic Tailwind classes `icon-[tabler--<name>]`; the plugin generates CSS (inline SVG masks) at build time only for icons that appear in source. No runtime icon requests.
2. **Single icon registry:** all icon class strings live in `packages/ui/src/icons/registry.ts` (`ICONS = { home: 'icon-[tabler--home]', … } as const`). Components render icons only through `<Icon name="home" />` from `@fokuslah/ui`. Data-driven icons (e.g. habit icons) store a registry key; allowed keys for user data are listed in `packages/shared/src/constants/icons.ts`, and a unit test asserts they exist in the registry.
3. **Android:** `pnpm generate:icons` (`tools/codegen/android-icons.ts`) converts every registry icon from `@iconify-json/tabler` into Android VectorDrawables `apps/android/app/src/main/res/drawable/ic_tabler_<name>.xml` (committed; CI drift check). Compose uses `painterResource(R.drawable.ic_tabler_<name>)`. Third-party Compose icon packs are not used.
4. **Fonts:** Inter from `@fontsource-variable/inter` for body text and Plus Jakarta Sans from `@fontsource-variable/plus-jakarta-sans` for headings (both bundled locally); CJK text uses system fonts. `next/font/google` and font CDNs are not used.
5. **Other assets:** MediaPipe models/WASM, music, backgrounds, and images are served from the app's own origin.
6. **Enforcement:** forbidden packages (`@iconify/react`, `iconify-icon`, `lucide-react`, `@tabler/icons-react`, `react-icons`, `next/font/google`) are blocked by ESLint `no-restricted-imports`; the CSP allows only own origins (plus `www.youtube-nocookie.com` frames); a Playwright test fails on any request to a non-allowed origin.

## Consequences

- Fully offline-capable UI assets; no visitor data sent to icon/font CDNs.
- Adding an icon requires editing the registry (and regenerating Android drawables if the app uses it) — a deliberate, reviewable step.
- Class names must be literal strings (Tailwind scanning), which the registry guarantees.

## Alternatives Considered

- **`@iconify/react` with offline collections (`addCollection`):** Works offline but either bundles the entire Tabler set (large) or requires manual per-icon imports; risk of accidental API fallback.
- **`@tabler/icons-react`:** Offline and tree-shakeable, but bypasses Iconify (stack requirement) and does not help Android.
- **`unplugin-icons`:** Build-time components, but no Turbopack support in Next.js 16.
