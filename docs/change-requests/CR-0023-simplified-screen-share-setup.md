# CR-0023: Simplified screen-share setup flow (direct share)

| Field                         | Value                                                             |
| ----------------------------- | ----------------------------------------------------------------- |
| Status                        | APPLIED                                                            |
| Requested by                  | lukashow                                                          |
| Date                          | 2026-12-04                                                        |
| Phase                         | P1 (screen monitoring scope)                                      |
| Type                          | CHANGE_BEHAVIOR                                                   |
| Breaking for implemented code | no (UI flow + flag; API contract unchanged)                       |

## 1. Request (verbatim)

> Okay, I found that this is tooooooooooooooooooooo complex. Let's make it simpler. THe UX flow is like this: tick screen sharing -> consent screen -> directly click "Allow and Share my Screen Now". How do you think? We will just put a flag to disable those extension features and just use the most traditional visual checking method for now.

## 2. Interpretation

- The pre-session SCREEN setup on the web app becomes a single direct flow: tick the SCREEN method → consent dialog → one button **"Allow and share my screen now"** that records consent and immediately opens the native `getDisplayMedia` picker.
- The extension-binding path (bound mode, host challenge, binding probe, separate browser-only disclosure) moves behind a **client feature flag** (`SCREEN_BINDING`, default off). With the flag off, the UI never probes for an extension and never renders binding status or the two-path choice.
- Simple mode is the existing **browser-only session mode** at the API level: the session is created with `browserOnlyConsentVersion` and the current lease/socket/upload contract is unchanged.
- The per-session consent cadence is kept (decision 2): the consent dialog appears for every session start; the single button records the session-scoped consent and opens the picker in one gesture.
- The on-device sensitive-screen veto worker (BR-SCR-17) remains mandatory before any upload in simple mode — unchanged privacy posture (PRV-01…09).
- Extension-bound mode code, sockets, tests and rules stay in the codebase, dormant while the flag is off; re-enabling the flag restores the current two-path UI.

## 3. Decisions

| #   | Question                                                                                           | Decision                                                                 | Decided by                  |
| --- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | --------------------------- |
| 1   | Keep or remove the extension-bound mode?                                                           | Keep all code behind a new client flag, default off                      | user (recommended option)   |
| 2   | Pre-upload privacy guard in simple mode?                                                           | Keep the local sensitive-screen veto worker (BR-SCR-17)                  | user (recommended option)   |
| 3   | Consent semantics of the single button?                                                            | Per-session consent shown every session; button records consent + shares | user                        |
| 4   | Simplify the API mode contract (`browserOnlyConsentVersion`, socket lease events)?                 | No — keep the API contract as-is; only the UI flow changes               | user (recommended option)   |

## 4. Impact Analysis

### 4.1 Documentation edits (in apply order)

| #   | File & section                                                                                          | Edit                                                                                                                                                                                              | New/changed IDs                          |
| --- | ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| 1   | `packages/shared/src/constants/feature-flags.ts` (code, applied via this CR's implementation)             | Add `SCREEN_BINDING: 'FEATURE_SCREEN_BINDING'` client flag (web build-time `NEXT_PUBLIC_FEATURE_SCREEN_BINDING`, default off). Server never gates on it; bound-mode API/socket behavior remains available.                          | FEATURE_FLAGS entry                       |
| 2   | `docs/business/feature-rules.md` §5 (screen monitoring)                                                   | Amend **BR-SCR-15**: with the binding flag off, the default SCREEN setup is the direct single-consent flow; extension-bound path applies only when the flag is on. BR-SCR-10/13/14 marked "binding flag on only".                    | BR-SCR-15 (amended)                       |
| 3   | `docs/features/screen-monitoring.md` §1 (flow) and FR-SCR-10/FR-SCR-16, AC-SCR-17                         | §1: replace the two-path pre-session step with: tick → single consent dialog ("Allow and share my screen now", per-session, includes the fallback disclosure content) → picker. FR-SCR-16: one combined disclosure per session. FR-SCR-10: flag-on only. | FR-SCR-16 (amended), FR-SCR-10 (amended) |
| 4   | `docs/features/screen-monitoring.md` acceptance criteria                                                 | New AC for the direct flow (flag off): one tick → one dialog → one button → picker; no extension probe traffic; session created with `browserOnlyConsentVersion`; veto still applied.                                                | AC-SCR-22 (new)                           |
| 5   | `docs/CHANGELOG.md` `[Unreleased]`                                                                        | Entry: simplified screen-share setup; extension binding behind flag.                                                                                                                               | —                                         |

### 4.2 Code & roadmap impact

| Area                                           | Impact                                                                                                                                                                                                                                                                                              |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Implemented WPs affected (from PROJECT_STATE)  | M4-04 (browser-only flow UI), M4-03/M7-04 UI surfaces reworked; the Dec-3 merge regression (fallback UI lost from the proctoring panel) is superseded by this flow.                                                                                                                                   |
| New / changed WPs in ROADMAP                   | New WP: "Simplified direct screen-share setup + SCREEN_BINDING flag" (web only; API/extension untouched).                                                                                                                                                            |
| Database / API breaking?                       | No. `browserOnlyConsentVersion`, leases, socket events, OpenAPI all unchanged.                                                                                                                                                                                     |
| New dependencies / ADR needed?                 | No new dependencies. No ADR (no architectural decision change; flag follows existing BR-GEN-06 pattern).                                                                                                                                                            |

### 4.3 Risks & open points

- Per-session consent every session (decision 3) means one dialog per session start — deliberate; can be relaxed later via CR if it feels heavy.
- The existing e2e `browser-only-screen.spec.ts` and unit tests for the two-path flow must be updated to the single-flow UI (flag-off default); a flag-on variant should cover the dormant bound path.
- Server-side pairing/lease events stay live even with the flag off (contract unchanged); no user-visible path triggers them.
- `screen-setup.tsx`'s `ScreenSetup` component is currently dead code after the Dec-3 merge; the new flow replaces the proctoring-panel inline UI and the dead component is removed.

## 5. Application Log

| Commit | Summary |
| ------ | ------- |
| 64d5d8a | Proposed |
| 3cede7c | Applied rules: BR-SCR-15 amended, BR-SCR-10/11/13/14 flag-scoped, FR-SCR-10/16 amended, AC-SCR-23 added, SCREEN_BINDING flag |
| 08a189b | Roadmap M4-05, PROJECT_STATE, CHANGELOG entries |
| d5e7e60 | feat(web): read NEXT_PUBLIC_FEATURE_SCREEN_BINDING build flag |
| 76d107c | feat(web): direct screen-share setup flow with single consent gesture |
| 1b50fcd | test(web): cover the direct screen-share setup flow |
| 954c47c | docs(docs): mark cr-0023 applied |
| 1644d4b | docs(docs): track m4-05 active work in project state |

`pnpm docs:check`: pass (185 files, 610 IDs, 0 errors, 0 warnings)
