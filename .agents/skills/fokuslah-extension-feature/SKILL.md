---
name: fokuslah-extension-feature
description: Use when building or changing the Fokuslah! browser extension in apps/extension (WXT, Chrome and Firefox MV3) — background logic, DNR blocking rules, popup/options/blocked pages, permissions, and tests.
---

# Build extension functionality

Authority: `docs/architecture/extension.md`, `docs/features/enforcement.md`, `docs/features/screen-monitoring.md` FR-SCR-08, ADR 0012, PRV-04.

## Rules

- Entry points only in `apps/extension/src/entrypoints/` (`background.ts`, `popup/`, `options/`, `blocked/`); shared logic in `src/shared/`. The only additional content entrypoint is the isolated top-frame nudge under FR-ENF-13; no scraping, credentials or broad injection.
- Permissions are fixed in `architecture/extension.md` §3; adding a permission requires approval.
- Pure logic (DNR rule building, domain extraction, dedupe) lives in plain TS modules with Vitest tests; browser APIs stay in thin adapters.
- API calls via `@fokuslah/sdk`; runtime messages validated with Zod schemas in `src/shared/messages.ts`; check `sender.id`.
- Keep active-tab events domain-only. The sole exception for richer data is separately opted-in, ephemeral live prompt context under BR-SCR-13 and PRV-04, including a bounded supported-site redacted title. Never send raw URLs or arbitrary titles; fail closed on sensitive/unknown eligibility.
- UI uses `@fokuslah/ui` + `<Icon>`; strings via the extension i18n files (en, ms, zh_CN).

## Commit sequence

pure module + test → adapter → background wiring → UI component(s) → translations → e2e spec (`apps/extension/tests/e2e/`).

## Verify

`pnpm --filter @fokuslah/extension lint typecheck test`, `pnpm --filter @fokuslah/extension build` and `build:firefox`, `pnpm test:e2e:extension`; Firefox manual checklist (`apps/extension/tests/manual/firefox-checklist.md`) for behavior that differs per browser — report it as manual if not run.
