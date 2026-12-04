# CR-0024: Decouple screen sharing from the extension entirely

| Field                         | Value                                                                          |
| ----------------------------- | ------------------------------------------------------------------------------ |
| Status                        | APPLIED                                                                         |
| Requested by                  | lukashow                                                                       |
| Date                          | 2026-12-04                                                                     |
| Phase                         | P1 (screen monitoring scope)                                                   |
| Type                          | REMOVAL (behavior change)                                                      |
| Breaking for implemented code | yes (web UI + extension pairing code + API sockets; no REST/DB break)          |

## 1. Request (verbatim)

> Just completely decouple the screen sharing feature with the extension at all.

## 2. Interpretation

- Screen monitoring (capture, checks, violations, Privacy Pause) runs **only** in the direct browser-only flow introduced by CR-0023; the `FEATURE_SCREEN_BINDING` flag and every extension-coupled path are removed.
- The extension keeps its other features (blocking, launcher, nudges, device registration) but **no longer participates in screen monitoring**: no pairing, no host challenge, no active-tab signal, no transient enrichment.
- API removes the screen-binding socket events (`screen:pair`, `screen:sample`, `screen:refresh`, `screen:share`, `screen:release`; `screen:fallback-lease` stays as the direct flow's lease), the pairing store and the tab-context check input. REST resources and the DB schema are otherwise unchanged.
- Transient browser enrichment (BR-SCR-13/FR-SCR-13) is removed with the binding it depends on; check relevance uses the captured image only.
- `POST /screen-checks` request payloads lose the optional reviewed tab-context field; OpenAPI + SDKs regenerate.

## 3. Decisions

| #   | Question                                 | Decision                                    | Decided by                 |
| --- | ---------------------------------------- | ------------------------------------------- | -------------------------- |
| 1   | Scope: all apps + specs, or web only?    | Full decouple (web, extension, API, docs)   | user (recommended option)  |
| 2   | Transient tab-context enrichment?        | Remove with the binding                     | user (recommended option)  |

## 4. Impact Analysis

### 4.1 Documentation edits (in apply order)

| #   | File & section                                                | Edit                                                                                                                                                                      | New/changed IDs                                            |
| --- | ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| 1   | `docs/business/feature-rules.md` §5                            | BR-SCR-10, 11, 13, 14 → deprecated (struck, `**Deprecated by CR-0024**`). BR-SCR-15 rewritten: direct browser-only flow only, no binding, no flag. BR-SCR-17 simplified (veto remains; bound-mode clause dropped). | BR-SCR-10/11/13/14 (deprecated), BR-SCR-15/17 (rewritten)   |
| 2   | `docs/features/screen-monitoring.md` §3, FR table, ACs         | §3 flow: single direct path. FR-SCR-10, 13 deprecated; FR-SCR-16 simplified; enrichment/tab-context removed from the API table and `POST /screen-checks`. New AC for the fully decoupled flow. | FR-SCR-10/13 (deprecated), AC-SCR-24 (new)                  |
| 3   | `docs/features/device-pairing.md`, `docs/features/android-app.md` | Remove screen pairing/enrichment references to the extension.                                                                                                             | —                                                           |
| 4   | `docs/architecture/monitoring.md`, `docs/architecture/extension.md` | Remove bound-mode/enrichment architecture notes.                                                                                                                          | —                                                           |
| 5   | `packages/shared/src/constants/feature-flags.ts` (code)        | Remove `SCREEN_BINDING` (follows this CR's implementation).                                                                                                                | —                                                           |
| 6   | `docs/CHANGELOG.md` `[Unreleased]`                             | Removal entry.                                                                                                                                                            | —                                                           |

### 4.2 Code & roadmap impact

| Area                                           | Impact                                                                                                                                                                                                                   |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Implemented WPs affected (from PROJECT_STATE)  | M4-03 (binding host checks), M4-04 (browser-only becomes the only path), M7-04 (tab signals → deprecated), M7-05 (extension banner references).                                                                            |
| New / changed WPs in ROADMAP                   | M4-05 respecified: "Decouple screen monitoring from the extension" (replaces the CR-0023 flag approach).                                                                                                                  |
| Database / API breaking?                       | Socket events removed (breaking for the extension client only). `POST /screen-checks` drops the optional tab-context field → OpenAPI/SDK regeneration. No DB change.                                                       |
| New dependencies / ADR needed?                 | None.                                                                                                                                                                                                                     |

### 4.3 Risks & open points

- The extension's screen-pairing code is removed; if pairing is ever needed again it returns via a new CR.
- `host-challenge.ts` (URL fragment flow), `socket-binding.ts` and the API pairing store are deleted; their tests go with them.
- Enrichment consent settings (`browserEnrichmentConsentAt`) become inert user data; kept in the DB, no migration (schema unchanged).

## 5. Application Log

| Commit | Summary |
| ------ | ------- |
| 2a351e7 / 3f7d4eb / 5923fa2 | schemas reduced to the lease channel; realtime catalog pruned; OpenAPI + SDK regenerated |
| 8515fd6 … e6b2d0f | API: browser-only lease store/pairing/binding, lease-only socket handlers, loss-recovery removal, focus-session decoupling, browser-only uploads open, enrichment removed, consent cancel |
| d8ce283 … b6c27b2 | web: lease-only binding source and socket channel, share control/runtime on the direct share, single-flow setup, host challenge + enrichment settings removed, copy reworded |
| f756b83 / 92e9416 | extension: bound-tab runtime and pairing specs removed |

**Staging amendment (user decision, 2026-12-04):** the M4-04 hold on browser-only uploads is lifted — checks run in the direct flow now; the local sensitive-screen veto worker ships with the M4-04 calibration release (BR-SCR-17 staging note, AC-SCR-24 staging note).

`pnpm docs:check`: pass (run before commit)
