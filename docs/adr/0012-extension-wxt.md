# ADR 0012: WXT for the Browser Extension

## Context

The scaffold builds the extension with plain `tsc`, which cannot produce a loadable Manifest V3 extension (no bundling, manifest references `.ts` files) and does not handle Chrome/Firefox manifest differences.

## Decision

Use WXT (Vite-based) with React, Tailwind CSS and `@fokuslah/ui` for popup/options/blocked pages, building separate Chrome and Firefox MV3 targets from one codebase.

## Consequences

- Entry points move to `apps/extension/src/entrypoints/`; the manifest is generated from `wxt.config.ts`.
- Shared UI components can be reused in the extension.

## Alternatives Considered

- **Vite + @crxjs:** Chrome-focused; Firefox needs extra manual handling.
- **Custom esbuild script:** Manual manifest and reload handling; more maintenance.
