# Feature: Screen Content Monitoring

| Phase                                                        | Domain keys                                   | Depends on                          | Rules                                                                                                                                         |
| ------------------------------------------------------------ | --------------------------------------------- | ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| P1 (capture + AI classification), P2 (extension tab signals) | `screen-monitoring` (+ `ai` infra, `presets`) | focus-sessions, users (consent), ai | BR-SCR-*, BR-AI-01/02, BR-MON-13, BR-DATA-01, [architecture/ai.md](../architecture/ai.md), [ADR 0011](../adr/0011-ai-provider-abstraction.md) |

## 1. Purpose

Check whether what is on the user's screen is relevant to their declared intended activity, flag distracting content, and feed violations into session metrics — with frames processed transiently and never stored.

## 2. Scope

**In (P1):** screen consent, distraction targets (user list + presets), screen capture via `getDisplayMedia`, periodic downscaled frame upload, server-side multimodal LLM classification, `ScreenCheck` records, `SCREEN_IRRELEVANT` violations, quota handling, degraded state.
**In (P2):** extension active-tab domain signals → `DISTRACTING_SITE` violations and check skipping.
**Out:** local OCR, recording/screenshots history, native desktop app monitoring, Android screen monitoring (excluded by scope).

## 3. User Flows

1. **Consent:** first selection of `SCREEN` → disclosure (frames sent to Fokuslah! server and AI provider for classification, not stored, which provider class is used, quota) → accept → `POST /users/me/consents {SCREEN_MONITORING}`.
2. **Distraction list** (`/settings/distractions`): add domains or app names; pick categories/presets (e.g. "Video streaming: youtube.com, netflix.com…", "Gaming: …"); remove entries.
3. **Pre-session:** intended activity required (pre-filled from the selected tasks, BR-SES-19); "Share your entire screen" picker (`displaySurface: 'monitor'` preferred); if the user shares a window/tab, show a warning that monitoring is limited to that surface.
4. **During session:** status chip "Screen ✓ last check 12 s ago: relevant"; when a violation is confirmed, the standard focus overlay shows "Your screen doesn't look related to: _Implement Shape class (OOP Assignment 1)_" (the current task, or the intended activity when no task is selected) with the category. With several selected tasks, content relevant to any of them counts as relevant (BR-SES-24).
5. **Share stopped** (user clicked browser "Stop sharing"): chip red, button "Resume screen monitoring"; no screen violations while stopped (not a violation itself).

## 4. Functional Requirements

| ID        | Requirement                                                                                                                                                                                                                                                                                                                                                                                       |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FR-SCR-01 | Capture uses one `MediaStream` from `getDisplayMedia({ video: { frameRate: 1 }, audio: false })`; frames are grabbed with `ImageCapture.grabFrame()` or a `<video>` + canvas fallback, preprocessed per BR-SCR-02, uploaded, then discarded.                                                                                                                                                      |
| FR-SCR-02 | Checks follow BR-SCR-01 timing, only in focus intervals, from the session host only.                                                                                                                                                                                                                                                                                                              |
| FR-SCR-03 | `POST /screen-checks` accepts `multipart/form-data` (`image` JPEG ≤ 400 KB, `sessionId`, `capturedAt`). The API validates ownership, active focus interval, MIME/size, decrements quota (BR-AI-01), calls the AI provider with the `screen-relevance` prompt (architecture/ai.md), validates output with `ScreenClassificationSchema`, persists `ScreenCheck` (no image), and returns the result. |
| FR-SCR-04 | The image buffer is held only in request memory; request logging MUST exclude bodies of this endpoint; the multipart parser must use memory storage (no temp files).                                                                                                                                                                                                                              |
| FR-SCR-05 | The client applies BR-SCR-03…06 to produce `SCREEN_IRRELEVANT` violations through the standard distraction pipeline.                                                                                                                                                                                                                                                                              |
| FR-SCR-06 | Provider timeout 15 s; on timeout/5xx return `502 AI_PROVIDER_UNAVAILABLE` (no quota consumed).                                                                                                                                                                                                                                                                                                   |
| FR-SCR-07 | Distraction targets: max 200 per user; domains normalized to registrable domain (lowercase, no scheme/path, punycode for IDN); app names trimmed (1–60). Adding a preset copies its items as targets with `presetId` (later preset changes do not modify user copies).                                                                                                                            |
| FR-SCR-08 | (P2) The extension emits `extension:active-tab` `{ domain, at }` on tab activation/navigation (domain only, never full URL or title); the server relays it to the host (`session:{id}`) only during an active session. The host applies BR-MON-13 and BR-SCR-09.                                                                                                                                  |
| FR-SCR-09 | `GET /screen-monitoring/status` returns today's quota usage and remaining checks.                                                                                                                                                                                                                                                                                                                 |

## 5. Data

`ScreenCheck`, `DistractionTarget`, `Preset (DISTRACTION_SITES, DISTRACTING_APPS)`, `AiUsage`, `DistractionEvent` — [domain-model.md](../business/domain-model.md) §3.4, §4.2, §7.6, §8.9.

## 6. API

| Method & path                           | Request                                              | Response                                                                                               | Errors                                                                                                                                                                  |
| --------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /screen-checks`                   | multipart (see FR-SCR-03)                            | `ScreenCheckResultSchema` `{ id, checkedAt, relevance, category, confidence, quota: { used, limit } }` | `SESSION_NOT_FOUND`, `SESSION_NOT_IN_FOCUS`, `SCREEN_IMAGE_INVALID`, `AI_QUOTA_EXCEEDED`, `AI_PROVIDER_UNAVAILABLE`, `AI_INVALID_OUTPUT`, `MONITORING_CONSENT_REQUIRED` |
| `GET /focus-sessions/:id/screen-checks` | —                                                    | `ScreenCheck[]`                                                                                        | `SESSION_NOT_FOUND`                                                                                                                                                     |
| `GET /screen-monitoring/status`         | —                                                    | `{ usedToday, limit, resetsAt }`                                                                       | —                                                                                                                                                                       |
| `GET /distraction-targets`              | —                                                    | `DistractionTarget[]`                                                                                  | —                                                                                                                                                                       |
| `POST /distraction-targets`             | `CreateDistractionTargetSchema`                      | `201 DistractionTarget`                                                                                | `DISTRACTION_TARGET_EXISTS`, `DISTRACTION_TARGET_LIMIT`                                                                                                                 |
| `POST /distraction-targets/from-preset` | `{ presetId }`                                       | `DistractionTarget[]` (created)                                                                        | `PRESET_NOT_FOUND`                                                                                                                                                      |
| `PATCH /distraction-targets/:id`        | `UpdateDistractionTargetSchema` (category, P2 flags) | `DistractionTarget`                                                                                    | `DISTRACTION_TARGET_NOT_FOUND`                                                                                                                                          |
| `DELETE /distraction-targets/:id`       | —                                                    | `204`                                                                                                  | 〃                                                                                                                                                                      |
| `GET /presets?kind=`                    | —                                                    | `Preset[]` (active only)                                                                               | —                                                                                                                                                                       |

## 7. Realtime Events

| Event                       | Direction            | Payload                      |
| --------------------------- | -------------------- | ---------------------------- |
| `extension:active-tab` (P2) | Extension → S → host | `{ sessionId?, domain, at }` |

## 8. UI

Routes: `/settings/distractions`, screen sections inside `/focus`, `/focus/prepare`, active session chip, summary "Screen checks" timeline (relevance by time; no images).

## 9. Platform Notes

Extension (P2) needs `tabs` permission to read active tab URLs; it extracts the domain locally and sends only the domain.

## 10. Acceptance Criteria

| ID        | Criterion                                                                                                                                                         |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-SCR-01 | With `AI_PROVIDER=mock` returning IRRELEVANT(0.9) twice consecutively, a `SCREEN_IRRELEVANT` violation starts at the first check time; a RELEVANT result ends it. |
| AC-SCR-02 | One IRRELEVANT result followed by UNCERTAIN then IRRELEVANT does start a violation (UNCERTAIN does not reset), but IRRELEVANT(0.5) does not count.                |
| AC-SCR-03 | `POST /screen-checks` with a 2 MB image returns 400 `SCREEN_IMAGE_INVALID`; with a PNG returns 400.                                                               |
| AC-SCR-04 | No file is written to disk and no log line contains image bytes during a screen check (verified by test asserting logger calls and temp dir unchanged).           |
| AC-SCR-05 | The 601st check of the day returns 429 `AI_QUOTA_EXCEEDED`; a provider failure does not increase usage.                                                           |
| AC-SCR-06 | A check for a session in a break returns 409 `SESSION_NOT_IN_FOCUS`.                                                                                              |
| AC-SCR-07 | Adding `https://www.YouTube.com/watch?v=x` as a target stores `youtube.com`.                                                                                      |
| AC-SCR-08 | (P2) Switching to a tab on a distraction-target domain for longer than the grace period produces a `DISTRACTING_SITE` violation.                                  |
| AC-SCR-09 | The prompt builder snapshot for a session with two selected tasks contains both task titles (current marked) and no task notes or document text.                  |

## 11. Test Requirements

Unit: domain normalization (shared validator), screen violation state machine. API e2e with mock AI provider: AC-SCR-01…07. Playwright: Chromium `--auto-select-desktop-capture-source=Entire screen` to exercise capture with mock provider.
