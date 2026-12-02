# CR-0018: Make the browser extension popup a launcher

| Field                         | Value                                                                                                |
| ----------------------------- | ---------------------------------------------------------------------------------------------------- |
| Status                        | APPLIED                                                                                              |
| Requested by                  | Project owner                                                                                        |
| Date                          | 2026-12-02                                                                                           |
| Phase                         | P1 · M7-03 follow-up                                                                                 |
| Type                          | CHANGE_BEHAVIOR · REMOVAL (extension UI only)                                                        |
| Breaking for implemented code | Yes for the existing popup UX and its tests; no public API, stored-data or browser permission change |

## 1. Request (verbatim)

> Simplify browser extension UI (`apps/extension`) to a minimal launcher-only popup (keep only MV3-required functions)
>
> Requirement:
> `/settings/blocking` on the web app already owns blocking, enrichment, and nudge settings, and `/focus` owns session controls and daily progress. Simplify the browser extension's user-facing UI (popup and options) so it acts strictly as a lightweight launcher and status indicator, avoiding duplicated settings/session UI.
>
> What to REMOVE from the extension UI:
>
> - Remove duplicated session controls (pause / resume / stop / remaining timer) from the popup.
> - Remove duplicated enforcement status cards (focus lock, daily lock, unlock countdown) and daily progress metrics from the popup.
> - Keep `apps/web` (`/focus` and `/settings/blocking`) as the single UI for managing focus sessions, blocking rules, enrichment, and nudge preferences.
>
> What MUST STAY in the extension (required by MV3 / privacy / enforcement rules):
>
> 1. Background service worker / event page (`background.ts`): DNR website blocking, active-tab domain tracking, bound SCREEN session readiness, disconnect detection, and realtime socket lifecycle remain unchanged.
> 2. Auth & device registration: sign-in form (when logged out) and sign-out button (when signed in) so the extension can authenticate, store tokens locally, and register/bind the browser installation (`POST /devices`).
> 3. Browser permission grants: user-gesture buttons inside the extension (popup or options) for Firefox `<all_urls>` host access and the optional `scripting` + `webNavigation` nudge permission, shown with clear disclosure when missing/revoked.
> 4. Launcher links: minimal status badge (connected / disconnected / permission needed) plus direct buttons to open Fokuslah! (`/focus`) and Blocking Settings (`/settings/blocking`).
> 5. Blocked page (`blocked.html`) and opt-in nudge content entrypoint (`nudge.content.ts`) remain unchanged.
>
> Constraints:
>
> - Do not relax any M7 security, privacy (`PRV-*`), DNR blocking (`AC-ENF-*`), or bound SCREEN signal (`AC-SCR-*`) invariants.
> - Identify which specs (`docs/architecture/extension.md`, `docs/features/enforcement.md`, `apps/extension/tests/manual/firefox-checklist.md`, and Playwright/unit tests) need to be updated to match the simplified launcher UI.
>
> Analyze impact across all docs and draft the CR for approval without editing specs or code yet.

## 2. Interpretation

- The popup answers “is my browser companion connected?” and “where do I go?” It is not a timer, enforcement dashboard or remote control. Remove phase, session details, pause/resume/end (including end confirmation), remaining time, lock cards/countdown and daily progress. No equivalent controls in Options.
- Signed out: retain the accessible login form, link to web registration (no extension signup) and a route to Firefox site-access repair even before login. Signed in: show sign-out, one status indicator and first-party launchers. Blocking Settings remains subject to the existing signed-owner/browser-feature gate; do not offer a dead or unauthorized route.
- Keep a small **Browser permissions & privacy** Options page. Web owns account settings. Only the extension can request/revoke its browser grants or edit its installation-local list of private domains. These are not another copy of the account settings.
- UI removal does not remove background inputs or change their timing. The blocked page retains its independently authorized emergency unlock, redacted display and navigation. The existing nudge presenter and teardown remain unchanged.

## 3. Decisions

| Question                                                              | Decision                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Decided by                                                          |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Where do I control my session, daily progress or account preferences? | Open Focus or Blocking Settings on the web, not extension controls. Keep login, local tokens, idempotent browser registration, logout and the existing same-browser binding proof.                                                                                                                                                                                                                                                                                                                                                                                          | Requester                                                           |
| What does the badge mean?                                             | Proposed precedence for an authenticated installation: **Permission needed** when required host access is known missing/revoked; otherwise **Connected** only on affirmative registered/live connection evidence, **Disconnected** otherwise. Do not present unknown state as healthy. The badge does not assert that a session is bound, rules are applied, or SCREEN is ready. An optional missing nudge grant is disclosed separately when applicable, never a baseline failure. The toolbar notification badge is a different surface.                                  | Proposed for approval                                               |
| Where do OS/browser grants and private-site exclusions live?          | Keep Options reachable from the popup. Host access and optional nudge grants use separate explanatory controls, requested directly inside a click handler; no automatic prompt or combined grant. Web account nudge opt-in alone grants nothing; enable local presentation only after the existing account consent and browser grants. Allow local withdrawal even after account authority is lost; denial/revocation must not disable normal blocking. Keep the private-sites editor Options-only, local and unsynced; do not move domains to web, API, telemetry or logs. | Requester (grants and consent); proposed placement preserves PRV-04 |
| Which URLs open?                                                      | From the launcher, use only the configured first-party web origin and supported locale, targeting `/focus` and `/settings/blocking`. The existing focus command opens `/focus/session/:id` during a session and is shared by the blocked page: distinguish the launcher's intent rather than changing blocked-page behavior. The web route may itself route the user to their session. No caller-supplied URL, return URL or credential transfer.                                                                                                                           | Requester (destinations); proposed implementation boundary          |

## 4. Impact analysis

### 4.1 Documentation changes on approval (apply order)

| File & section                                                                         | Conflict or clarification → change                                                                                                                                                                                                                                                                                              | IDs                                |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| [Product scope](../product/scope.md) P1 §5.1                                           | Clarify web vs. installation-local UI ownership. Keep browser enforcement and SCREEN in the same release.                                                                                                                                                                                                                       | No phase change                    |
| [Feature matrix](../features/README.md) §2 Platform Coverage                           | Replace “Mini stats in popup”; clarify “Observe” means companion participation, not a popup session controller. Keep notification badge separate.                                                                                                                                                                               | —                                  |
| [Focus sessions](../features/focus-sessions.md) §9                                     | Replace “pause/resume/stop buttons call the same endpoints” and the phase/remaining-time requirement with the Focus launcher. Host controls and explicit web Resume after disconnect stay.                                                                                                                                      | No session rule or API change      |
| [Analytics](../features/analytics.md) §9                                               | Remove “today's productive time vs daily goal only” from the popup. No popup analytics request or display. Keep web analytics and server daily-lock calculations.                                                                                                                                                               | No analytics AC retired            |
| [Enforcement](../features/enforcement.md) §§8–11                                       | Specify the minimal launcher, browser-grant recovery, local privacy exception and absence of duplicate controls. Preserve blocked-page unlock and every blocking criterion.                                                                                                                                                     | Add AC-ENF-15; retain AC-ENF-01…14 |
| [Extension architecture](../architecture/extension.md) §§1, 3–6, 8                     | Replace §5’s “enforcement status (focus lock, daily lock, unlock countdown)” and session/dashboard requirements. Replace §4’s “cache for popup” purpose without dropping events needed for enforcement/SCREEN. Document allowlisted launcher destinations, status semantics, minimal Options and existing privilege boundaries. | ADR 0012 unchanged                 |
| [Roadmap](../ROADMAP.md) M7-03                                                         | Add launcher acceptance to M7-03’s _Done when_. M7-04 signal coverage and M7-05 web settings stay with their owners. No new WP or sequencing change.                                                                                                                                                                            | M7-03 owns AC-ENF-15               |
| [Project state](../PROJECT_STATE.md) M7-03 and [changelog](../CHANGELOG.md) Unreleased | Mark merged full-popup UI as needing this follow-up, not already simplified. Preserve historical checks; note approved scope separately from delivery. Do not close Firefox or Redis release gates.                                                                                                                             | CR-0018                            |

**Reviewed, retain as written:** product vision/journeys, glossary, business rules (§§2–6, 8–9), permissions, notifications, domain model, auth and device-pairing specs (client authentication/registration are not changing); screen monitoring, realtime, API and database contracts (privacy, grace, suppression, authenticated binding and disconnect/explicit Resume); architecture overview and ADRs 0012/0020 (WXT/React/MV3 and delivery timing stand); PRV-01…09, testing standards and feature flags. No dependency, migration, endpoint, analytics formula, Android work, store permission expansion or ADR. Do not rewrite historical CRs or completed-task records.

### 4.2 Implementation and acceptance evidence (future M7-03 work)

| Area                   | Planned change and verification                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Popup and Options      | Update `apps/extension/src/entrypoints/popup/App.tsx`, `options/App.tsx`, supporting UI, the three `public/_locales` catalogs (en/ms/zh_CN) and extension README. Reuse the grant/revoke helpers and protected `PrivateSitesForm`. Test keyboard access, labelled status (not color alone), loading/error, sign-in/out, and permission denial/repair. No timers, metrics or account preference switches, including during an active session.                                                                                                                        |
| Privileged UI messages | In `src/shared/sender.ts`, `runtime.ts`, `messages.ts`, `snapshot.ts` (under the extension) and the internal `packages/schemas/src/enforcement/extension-message.schema.ts` as needed: retire the popup-only `SESSION` action and reject stale messages; send the launcher only the status/capabilities it needs. Do not remove authenticated device, policy, lock, timing or session state needed internally or by the verified blocked page. Do not widen blocked-page/message sender privileges. No new web bridge.                                              |
| Vitest                 | Update `apps/extension/tests/surfaces.spec.tsx`, `privileged-messages.spec.ts`, and popup-only assertions in `presentation.spec.ts` as applicable. Assert authorized launchers (including active-session case), no session mutations or analytics reads on open, one status, deny/revoke flows, and settings hidden when browser enforcement is off. Keep blocked-page redaction tests, local private-sites protections, account-nudges/nudge-consent, registration, DNR, lease and bound-tab tests. Do not delete tests for behavior that still exists.            |
| Built Chromium / web   | Extend `apps/extension/tests/e2e/enforcement.spec.ts`: sign in, observe status, launch both localized routes, verify no popup controls in an active session, deny/regrant and sign out. Exercise the browser-off case and browser-on/Android-off isolation. Keep real blocklist/allowlist/removal/intercept checks and `nudge.spec.ts` assertions. Reuse web `blocking-settings.spec.ts` and `focus-sessions.spec.ts` under `apps/web/tests/e2e/` for the controls’ actual owners; exercise account revocation from web.                                            |
| Firefox manual gate    | Update `apps/extension/tests/manual/firefox-checklist.md`: replace **Popup owner controls** with launcher/absence checks and perform pause/resume/end on web. Check all three locales; withhold, grant and revoke baseline host access (including pre-login), then independently deny/grant/revoke nudges. Verify private-domain suppression, blocking while optional permissions are denied, verified blocked-page unlock, worker wake/reconnect and explicit web Resume. Keep manual cases **NotRun** until performed on Firefox; building the XPI is not a pass. |
| Non-regression gates   | Retain AC-ENF-02…04/08/11, AC-DEV-10 and AC-SCR-08/10/11/15: DNR timing/expiry, optional verified nudge, registration, bound-only signals, sensitive/private suppression and penalty-free disconnect pause. Both enforcement flags stay off by default. No new host grants, third-party requests or persisted browsing data.                                                                                                                                                                                                                                        |

**Acceptance boundary:** AC-ENF-15 (proposed) passes when the launcher/Options cases above work on built Chromium and the Firefox checklist, while the existing web flows and enforcement/privacy regression tests still pass. No live release evidence is claimed by this proposal.

### 4.3 Risks and open points

- Do not confuse a “launcher-only popup” with deleting Options: Firefox may need host permission before its first authenticated API call. Deleting the private-site editor would also remove the user's local exclusion path. Retaining both is part of the proposed design.
- The request names `nudge.content.ts`; this checkout instead uses `apps/extension/src/shared/nudge/presenter.ts` and `banner.ts` for verified, on-demand injection. Preserve that path. Do not add a persistent content script or relax the manifest to match a filename.
- Dropping visuals must not drop policy data used by DNR or the blocked page. Conversely, hiding a button while leaving its privileged session-mutation command callable would not implement a launcher-only surface.

## 5. Application log

Approved by the project owner on 2026-12-02 and applied to the specifications on the local CR branch.

| Commit    | Change                                                                     |
| --------- | -------------------------------------------------------------------------- |
| `e3fd8ed` | Record approval.                                                           |
| `e498382` | Set product-level ownership of the web and extension surfaces.             |
| `c2c4882` | Align the feature matrix, focus sessions and analytics.                    |
| `fa60150` | Add AC-ENF-15 and the permission-recovery test requirements.               |
| `f1bc856` | Specify popup status, Options, launcher navigation and message boundaries. |
| `e1d8832` | Assign the new acceptance criterion to M7-03.                              |
| `9f761fd` | Record the M7-03 implementation gap and open release gates.                |
| `2dee5a9` | Record the specification change in the unreleased changelog.               |
| `98dbcaf` | Clarify that the blocked page keeps its redacted display.                  |

Documentation checks passed with zero errors and warnings. No implementation, test or checklist result changed. The M7-03 follow-up, Firefox manual QA and Redis durability verification remain open.
