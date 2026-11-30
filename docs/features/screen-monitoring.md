# Feature: Screen Content Monitoring

| Phase | Domain keys | Depends on | Rules |
|---|---|---|---|
| P1 (capture, AI classification and browser signals) | `screen-monitoring` (+ `ai` infra, `presets`) | focus-sessions, users (consent), ai | BR-SCR-*, BR-AI-01/02, BR-MON-13, BR-DATA-01, [architecture/ai.md](../architecture/ai.md), [ADR 0011](../adr/0011-ai-provider-abstraction.md) |

## 1. Purpose

Check whether what is on the user's screen is relevant to their declared intended activity, flag distracting content, and feed violations into session metrics — with frames processed transiently and never stored.

## 2. Scope

**In (P1):** screen consent, distraction targets (user list + presets), screen capture via `getDisplayMedia`, change-triggered downscaled frame upload with an eligible-time heartbeat, server-side multimodal LLM classification, `ScreenCheck` records, `SCREEN_IRRELEVANT` violations, quota handling, degraded state.
**In (P1):** extension active-tab domain signals → `DISTRACTING_SITE` violations and check skipping.
**Out:** local OCR, recording/screenshots history, native desktop app monitoring, Android screen monitoring (excluded by scope).

## 3. User Flows

1. **Consent:** first selection of `SCREEN` → disclosure (frames sent to Fokuslah! server and AI provider for classification, not stored, which provider class is used, quota) → accept → `POST /users/me/consents {SCREEN_MONITORING}`.
2. **Distraction list** (`/settings/distractions`): add domains or app names; pick categories/presets (e.g. "Video streaming: youtube.com, netflix.com…", "Gaming: …"); remove entries.
3. **Pre-session:** intended activity required (pre-filled from the selected tasks, BR-SES-19); "Share your entire screen" picker (`displaySurface: 'monitor'` preferred); if the user shares a window/tab, show a warning that monitoring is limited to that surface.
4. **During session:** status chip "Screen ✓ last check 12 s ago: relevant"; when a violation is confirmed, the standard focus overlay shows "Your screen doesn't look related to: *Implement Shape class (OOP Assignment 1)*" (the current task, or the intended activity when no task is selected) with the category. With several selected tasks, content relevant to any of them counts as relevant (BR-SES-24).
5. **Share stopped** (user clicked browser "Stop sharing"): chip red, button "Resume screen monitoring"; no screen violations while stopped (not a violation itself).

## 4. Functional Requirements

| ID | Requirement |
|---|---|
| FR-SCR-01 | Capture uses one `MediaStream` from `getDisplayMedia({ video: { frameRate: 1 }, audio: false })`; frames are grabbed with `ImageCapture.grabFrame()` or a `<video>` + canvas fallback, processed transiently; only eligible checks encode/upload per BR-SCR-02. Release buffers after each operation. |
| FR-SCR-02 | Checks follow BR-SCR-01 timing, only in focus intervals, from the session host only. |
| FR-SCR-03 | `POST /screen-checks` accepts `multipart/form-data` (`image` JPEG ≤ 400 KB, `sessionId`, `capturedAt`, optional request-only `tabContext` per BR-SCR-13). The API validates ownership, active focus interval, MIME/size, enforces quota (successful calls only, BR-AI-01), calls the AI provider with the `screen-relevance` prompt (architecture/ai.md), validates output with `ScreenClassificationSchema`, persists `ScreenCheck` (no image), and returns the result. |
| FR-SCR-04 | The image buffer is held only in request memory; request logging MUST exclude bodies of this endpoint; the multipart parser must use memory storage (no temp files). |
| FR-SCR-05 | The client applies BR-SCR-03…06 to produce `SCREEN_IRRELEVANT` violations through the standard distraction pipeline. |
| FR-SCR-06 | Provider timeout 15 s; on timeout/5xx return `502 AI_PROVIDER_UNAVAILABLE` (no quota consumed). |
| FR-SCR-07 | Distraction targets: max 200 per user; domains normalized to registrable domain (lowercase, no scheme/path, punycode for IDN); app names trimmed (1–60). Adding a preset copies its items as targets with `presetId` (later preset changes do not modify user copies). |
| FR-SCR-08 | (P1) The extension emits `extension:active-tab` `{ domain, at }` on tab activation/navigation (domain only, never full URL or title); only the bound extension of an active, consented SCREEN session with eligible page status emits during focus intervals; the server verifies ownership and delivers only to the current host, not the whole session room. The host applies BR-MON-13 and BR-SCR-09. |
| FR-SCR-09 | `GET /screen-monitoring/status` returns today's quota usage and remaining checks. |
| FR-SCR-10 | Enforce BR-SCR-10 before the picker and at session creation. Display the cause and offer retry or explicit SCREEN deselection; installation is not consent. |
| FR-SCR-11 | On confirmed loss follow BR-SCR-11. Show why the timer stopped, with Resume and End session. Do not report blocking as confirmed while disconnected. |
| FR-SCR-12 | The frontend screen worker detects significant change only; the server classifies. Follow BR-SCR-01/09 for baseline, confirmation, coalescing and heartbeat. Show heartbeat-only fallback if local inference is unavailable; no remote model fallback. |
| FR-SCR-13 | Accept only distinct fresh observations for confirmation under BR-SCR-04. Bind in-flight results to the observation generation; ignore stale, duplicate or replayed evidence. |
| FR-SCR-14 | Enforce worker-RAM lifetime and invalidation (BR-SCR-12). Show capture and sensitive-page suppression status; fail closed under BR-SCR-14, invalidate pending work and take a fresh baseline when eligible again. |
| FR-SCR-15 | Provide separate versioned enrichment opt-in and immediate revocation in settings. Display recipient, fields, purpose, exclusions and non-retention. Use BR-SCR-13 fields for one live request only; base SCREEN works without enhancement. |

## 5. Data

`ScreenCheck`, `DistractionTarget`, `Preset (DISTRACTION_SITES, DISTRACTING_APPS)`, `AiUsage`, `DistractionEvent` — [domain-model.md](../business/domain-model.md) §3.4, §4.2, §7.6, §8.9.

## 6. API

| Method & path | Request | Response | Errors |
|---|---|---|---|
| `POST /screen-checks` | multipart (see FR-SCR-03) | `ScreenCheckResultSchema` `{ id, checkedAt, relevance, category, confidence, quota: { used, limit } }` | `SESSION_NOT_FOUND`, `SESSION_NOT_IN_FOCUS`, `SCREEN_IMAGE_INVALID`, `AI_QUOTA_EXCEEDED`, `AI_PROVIDER_UNAVAILABLE`, `AI_INVALID_OUTPUT`, `MONITORING_CONSENT_REQUIRED` |
| `GET /focus-sessions/:id/screen-checks` | — | `ScreenCheck[]` | `SESSION_NOT_FOUND` |
| `GET /screen-monitoring/status` | — | `{ usedToday, limit, resetsAt }` | — |
| `GET /distraction-targets` | — | `DistractionTarget[]` | — |
| `POST /distraction-targets` | `CreateDistractionTargetSchema` | `201 DistractionTarget` | `DISTRACTION_TARGET_EXISTS`, `DISTRACTION_TARGET_LIMIT` |
| `POST /distraction-targets/from-preset` | `{ presetId }` | `DistractionTarget[]` (created) | `PRESET_NOT_FOUND` |
| `PATCH /distraction-targets/:id` | `UpdateDistractionTargetSchema` (category, web blocking flags) | `DistractionTarget` | `DISTRACTION_TARGET_NOT_FOUND` |
| `DELETE /distraction-targets/:id` | — | `204` | 〃 |
| `GET /presets?kind=` | — | `Preset[]` (active only) | — |

## 7. Realtime Events

| Event | Direction | Payload |
|---|---|---|
| `extension:active-tab` (P1) | Extension → S → host | `{ sessionId?, domain, at }` |

## 8. UI

Routes: `/settings/distractions`, screen sections inside `/focus`, `/focus/prepare`, active session chip, summary "Screen checks" timeline (relevance by time; no images).

## 9. Platform Notes

Extension (P1) needs `tabs` permission to read active tab URLs; the ordinary signal contains only the registrable domain. Optional live prompt context follows FR-SCR-15; no generic browsing feed.

## 10. Acceptance Criteria

| ID | Criterion |
|---|---|
| AC-SCR-01 | With `AI_PROVIDER=mock` returning IRRELEVANT(0.9) twice consecutively, a `SCREEN_IRRELEVANT` violation starts at the first check time; a RELEVANT result ends it. |
| AC-SCR-02 | One IRRELEVANT result followed by UNCERTAIN then IRRELEVANT does start a violation (UNCERTAIN does not reset), but IRRELEVANT(0.5) does not count. |
| AC-SCR-03 | `POST /screen-checks` with a 2 MB image returns 400 `SCREEN_IMAGE_INVALID`; with a PNG returns 400. |
| AC-SCR-04 | No file is written to disk and no log line contains image bytes during a screen check (verified by test asserting logger calls and temp dir unchanged). |
| AC-SCR-05 | The 601st check of the day returns 429 `AI_QUOTA_EXCEEDED`; a provider failure does not increase usage. |
| AC-SCR-06 | A check for a session in a break returns 409 `SESSION_NOT_IN_FOCUS`. |
| AC-SCR-07 | Adding `https://www.YouTube.com/watch?v=x` as a target stores `youtube.com`. |
| AC-SCR-08 | (P1) Switching to a tab on a distraction-target domain for longer than the grace period produces a `DISTRACTING_SITE` violation. |
| AC-SCR-09 | The prompt builder snapshot for a session with two selected tasks contains both task titles (current marked) and no task notes or document text. |
| AC-SCR-10 | Missing, busy, permission-denied or errored bound extension prevents SCREEN start and upload. Ready permits one start; timer-only and camera-only start without an extension and emit no tab telemetry even with prior consent. |
| AC-SCR-11 | With a fake clock, lose the bound installation's last socket: one system pause at loss, no uploads, focus credit or new distraction. Close open violations once without recovery credit. Duplicate loss or late results do nothing. Reconnect stays paused; only explicit Resume with fresh readiness, consent and live share restores the same remaining time. Cover running break, already paused, unrelated device loss and non-SCREEN controls. |
| AC-SCR-12 | With fake clock, worker and provider, assert a baseline, coalesced changes, idle and continuous-motion heartbeat, minimum dispatch gap and at most one in flight. Test visible/hidden tabs, missing/slow worker and no catch-up burst. Cold/warm/missing assets and WASM fallback make zero third-party requests. |
| AC-SCR-13 | On an unchanged screen, the first qualifying result schedules one fresh follow-up. Two distinct qualifying server results confirm from the first timestamp. A retry, cache hit, duplicate, low-confidence or stale result cannot confirm. Check quota at the last slot, failed provider call and exhausted quota. |
| AC-SCR-14 | Inspect worker state and test sinks: finite RAM-only hashes, no RGB/frames or derivatives in persistence, logs, telemetry or traces. Task/target/config/tab/host/share changes invalidate; end, logout, revoke, pause and disconnect purge. Late worker/provider results ignored; manual resume needs fresh evidence. |
| AC-SCR-15 | With mock provider verify only approved fields in one eligible prompt. Seed secrets/oversized titles and test unsupported templates, ambiguous share, SPA navigation, wrong installation and absent/stale/revoked consent. Sensitive/private or unknown eligibility suppresses sampling, hashes and uploads even at a deadline and with enrichment off: no violation, fresh baseline on exit. No body text, DB/log/trace/response evidence or stale replay. |

## 11. Test Requirements

Unit: domain normalization (shared validator), screen violation state machine. API e2e with mock AI provider: AC-SCR-01…07. Playwright: Chromium `--auto-select-desktop-capture-source=Entire screen` to exercise capture with mock provider.
