# CR-0019: Optional browser-only SCREEN and Privacy Pause

| Field | Value |
| --- | --- |
| Status | APPLIED |
| Requested by | Project requester |
| Date | 2026-12-03 |
| Phase | P1 · joint M4/M7 |
| Type | CHANGE_BEHAVIOR |
| Breaking for implemented code | Yes: readiness and privacy eligibility assumptions; no proposed breaking wire change |

## 1. Request (verbatim)

> Allow optional `getDisplayMedia`-only SCREEN monitoring fallback (without browser extension) with 1-click Privacy Pause and local SigLIP sensitive-screen pre-filter
>
> Requirement:
> Currently, `SCREEN` monitoring requires a bound browser extension (`CR-0003` / `BR-SCR-11`), blocking users who cannot or choose not to install the extension (e.g. restricted browsers or quick demos) even though `getDisplayMedia()` + server-side VLM already classify both browser and desktop activity.
>
> Add a consented **browser-only (`getDisplayMedia`) fallback mode** for `SCREEN` monitoring when no extension is installed/bound, while keeping the full extension-bound mode as the recommended default:
>
> 1. Two explicit SCREEN operating modes:
>    - **Extension-bound mode (default when extension is installed & ready):** Unchanged — exact domain/private-site/incognito auto-suppression, 0 ms `DISTRACTING_SITE` detection, DNR website blocking, and disconnect auto-pause (`BR-SCR-11`).
>    - **Browser-only fallback mode (when no extension is installed/bound):** Allows starting a `SCREEN` session using `getDisplayMedia()` + local SigLIP + server-side VLM (`ilmu-glm-5.3-flash`), with an explicit consent notice explaining that automatic URL/private-tab detection is unavailable without the extension.
>
> 2. One-click Privacy Pause (suspend/resume screen checks):
>    - Provide an accessible 1-click **"Pause screen checks"** / **"Resume screen checks"** control on the active session page (and floating Mini/PiP window when available) plus a keyboard shortcut.
>    - Pausing screen checks immediately suspends frame capture and uploads **without** stopping `getDisplayMedia` (no need to re-pick the screen) and **without** triggering a distraction violation or penalty.
>    - Resuming restarts capture from a fresh baseline.
>
> 3. On-device SigLIP sensitive-screen pre-filter (best-effort safety net):
>    - When the local SigLIP Web Worker (ADR 0021) is active, compare each candidate frame on-device against a small fixed set of sensitive-content text embeddings (e.g. banking, login, password, credit card, OTP/2FA forms) **before** any JPEG is uploaded to the API.
>    - If the sensitive score exceeds a conservative threshold, drop the frame locally (treat as `SUPPRESSED` with zero upload, zero quota charge, and zero violation).
>    - Disclose clearly in consent copy that this pre-filter is best-effort and does not replace the extension's deterministic domain suppression or manual Privacy Pause.
>
> Constraints & invariants:
> - Preserve all `PRV-*` rules: frames are never stored or logged; zero third-party browser requests; server-side VLM, 600/day quota, and verdict-only history remain unchanged.
> - Do not weaken extension-bound mode when an extension IS bound (extension disconnect during a bound session must still pause cleanly per `BR-SCR-11`).
> - Keep `en`, `ms`, and `zh-CN` localization for all new consent copy and Privacy Pause controls.

## 2. Interpretation

- Choose the mode at setup, not in response to a failed upload or lost binding. Default to bound when ready. A known bound but unhealthy installation gets repair/retry, not a silent downgrade. Another browser's installation cannot confer readiness. Timer-only is unchanged.
- Fallback needs separate versioned, informed opt-in and a live user-selected share. No tab lookup, domain evidence, enrichment, extension banners, DNR guarantees or site violations in fallback. Visual relevance still requires genuine server observations under the existing confirmation rules.
- Privacy Pause suspends screen sampling, not the session clock, native share, other monitoring components or independently active blocking. Show “checks paused; screen still shared”. Ending the share or revoking consent is distinct. Resume is explicit and requires eligible state.
- A local match only vetoes transmission; a non-match is not proof a screen is safe. No model output about sensitive content becomes history, telemetry, quota, a violation or a recovery.

## 3. Decisions for approval

| Issue | Decision approved by requester, 2026-12-03 |
| --- | --- |
| Privacy conflict | BR-SCR-14 says “Unknown eligibility fails closed”; PRV-04 requires enforcing it **before sampling**. A visual filter must sample first and can miss sensitive pages. Keep the bound rule unchanged. Authorize an explicit fallback-only exception in both rules, or keep unbound uploads disabled. Consent alone does not satisfy today's rule. |
| Missing, slow, invalid or crashed worker | Fail closed in fallback: no upload, including baseline, heartbeat and expedited confirmation. Show why and offer retry or timer-only. No unfiltered heartbeat. Bound deterministic exclusions run before any worker; keep existing bound behavior when the worker is unavailable. |
| Site timing and provider | Preserve BR-MON-13 / AC-SCR-08 (“longer than the grace period”); immediate matching is not an immediate violation. Use the existing configured server provider; the requested ILMU model is a deployment choice, not a new client call or a replacement default for CR-0017. |
| Scope of pause and shortcut | Offer Privacy Pause in both modes. In bound mode it suspends visual checks, not separate consented domain enforcement. Shortcut works while session page or interactive Mini/PiP has focus; do not promise a global hotkey. Use labelled keyboard-operable control with announced state and focus retained. |

## 4. Impact Analysis

### 4.1 Documentation edits (in apply order)

| # | Files under docs/ and sections | Proposed edit |
| --- | --- | --- |
| 1 | product/scope.md (P1); business/glossary.md (monitoring) | Define mode, Privacy Pause and limits of browser-only coverage. |
| 2 | business/feature-rules.md §§2–5, 10, 13; business/domain-model.md (session); business/permissions.md (consents) | Qualify BR-SES-01/03, BR-SCR-01/10/11/12/14; reserve BR-SCR-15…17 for mode, pause and veto. Specify authority, consent version and evidence lifetime. Keep quota and scoring rules. |
| 3 | features/screen-monitoring.md §§3–11; features/focus-sessions.md (setup, active session, Mini); features/enforcement.md and features/device-pairing.md (bound-only capabilities); features/README.md (map) | Reserve FR-SCR-16…18 and AC-SCR-17…20 for setup and downgrade prevention, pause races, local veto, and accessible localized controls. Split readiness expectations by mode; keep existing bound acceptance. |
| 4 | adr/ (successor decision referencing ADRs 0020/0021); architecture/monitoring.md, ai.md, extension.md, frontend.md | ADR 0021 says “Local SigLIP is a change detector”; assess separate veto purpose, text/image projection compatibility, threshold evidence, first-party packaging and supported Mini/PiP surfaces. |
| 5 | architecture/api.md, realtime.md, database.md (session contract, readiness and storage); standards/security.md §5; standards/testing.md (privacy fixtures) | Owner/host-scoped session mode, pause-generation invalidation, stale-result rejection; document exact PRV-04 decision. No new frame storage, client origins, jobs or notifications. |
| 6 | ROADMAP.md (joint P1 gate), PROJECT_STATE.md (affected WPs), CHANGELOG.md (Unreleased) | Schedule and track only after approval. No flag enablement or revised release claim here. |

### 4.2 Code & roadmap impact

- M4-03 (implemented): current BR-SCR-10 requires a ready extension “before opening the picker, uploading or creating a session”. Propose additive mode/consent fields, server-owned immutable session mode and compatibility default bound for old clients/records. Never accept a per-upload mode override. Review additive migration and generated contracts before implementation.
- M7-04 (now recorded Done; previously listed in progress at proposal): retain same-browser verification, pause-once disconnect and explicit Resume in bound mode. Test that reconnect, refresh, parallel tabs, missing permissions and stale clients cannot downgrade an existing session. M7-03/05 retain their blocking/permission behavior.
- Proposed M4/M7 follow-up gate: built Chrome and Firefox cover both setups; bound disconnect while Privacy Pause is active still pauses the timer. In fallback, no consent/no share means no capture. Exercise timer-only and share-ended separately. No new dependency proposed.
- Pause acceptance: invalidate the capture generation before another sample, cancel queued/in-flight work where possible, clear confirmation streak and worker state. Test pause during sampling, encoding, dispatch and response; no new dispatch or late penalty. A request already received cannot be unsent. Resume with a fresh frame on the same live share, no catch-up or stale confirmation.
- Filter acceptance: exercise every upload path with synthetic banking, login, password, card and OTP screens and benign lookalikes across locales. Inspect network, quota and history: a veto sends no request and leaves all three untouched. Test cold start, missing assets and crash; retain no user-derived embeddings or scores. Select a conservative threshold on held-out fixtures, document missed sensitive screens, benign suppressions and hardware latency before release; do not guess a numeric threshold.
- UI acceptance: consent distinguishes manual pause, probabilistic veto and deterministic bound exclusions, including what can reach the provider. Check en/ms/zh-CN, one click from page and supported Mini/PiP, shortcut conflicts, accessible names, announced state and no repicker on resume unless the share ended.

### 4.3 Risks & open points

The pivotal decision is whether unknown browser context may ever be sampled and uploaded. Even a working veto will miss some sensitive screens. Without the narrow policy exception, the fallback upload path must remain unavailable. Production model rights, device evaluation and existing rollout gates remain open; this proposal approves none of them.

## 5. Application Log

Approved explicitly by the requester on 2026-12-03, including the fallback-only PRV-04 exception. Applied to documentation; implementation and built-browser QA remain pending under M4-04.

| Commits | Application |
| --- | --- |
| `71449e2` | Record explicit approval. |
| `9b005cf`, `6b129ec` | Scope, vocabulary, rules, domain and permissions. |
| `022ac0c`, `ce688df` | Feature contracts, controls and acceptance. |
| `6cad4ba`, `b4ed9db`, `50ca3db` | ADR 0029, worker lifecycle, server authority and compatibility. |
| `ee1ef2b` | Security exception and test requirements. |
| `e271e94`, `ca985e9`, `e183b4c` | Roadmap, implementation gap and changelog. |

Implementation clarification (requester, 2026-12-03): require a fresh versioned opt-in per new browser-only session. Use a separate server-issued lease scoped to the owner, host socket and session. Never treat a client's MISSING status as authorization.

Verification: `pnpm docs:check` passed (180 files; zero errors and warnings). No runtime verification is claimed.
