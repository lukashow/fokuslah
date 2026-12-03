# CR-0021: Model-free visual change checks, quieter sharing, and an explainable Focus Timeline

| Field | Value |
| --- | --- |
| Status | PROPOSED — pending requester decisions and approval |
| Requested by | Fokuslah! project requester |
| Date | 2026-12-03 |
| Phase | P1 / v1.0, M4-03; bound M7-04 and M4-04 privacy regressions |
| Type | CHANGE_BEHAVIOR · TECH_DECISION · CLARIFICATION |
| Breaking for implemented code | Web behavior and client capture limit change. No new endpoint, database table, response field, provider change, permission or production flag proposed. |

Numbering: the previous CR-0020 and its architecture decision were reverted. Their identifiers remain in Git history; this is a different proposal against master at `6d51de1`, not a reapplication.

## 1. Request (verbatim)

> Draft a Fokuslah! change request (following the fokuslah-requirement-change workflow — analyze doc impact and draft the CR for approval without editing specs or application code yet) for the following M4 Screen Monitoring v1 upgrades:
>
> 1. Production Zero-ML Visual Change Detector (8x8 dHash + 32x18 Grayscale Block Diff)
> - Replace reliance on localhost-only SigLIP for v1 production change detection with a lightweight, pure-JS on-device visual change detector (0 MB model download, <1 ms on OffscreenCanvas/canvas, works in Chrome, Edge, and Firefox, zero frame/hash persistence).
> - Behavior:
>   - Sample locally on the existing capture stream every ~2s using an 8x8 dHash combined with a 32x18 grayscale block mean-absolute-difference (MAE) so both light-mode and dark-mode switches (e.g. VS Code -> Reddit/Twitter/YouTube) are detected.
>   - Apply a ~2s settle guard (ignore brief Alt-Tabbing or transient motion) before calling ScreenCadence.change() to trigger a fresh check at the existing SCREEN_MIN_DISPATCH_GAP_SECONDS (5s) gap.
>   - Skip redundant uploads only when the screen is truly unchanged/frozen (dHash diff <= 1 bit and 32x18 block diff near 0), while strictly preserving the existing configured heartbeat (30–60s, never exceeding SCREEN_HEARTBEAT_SECONDS = 60s) as a hard maximum safety check.
>   - Keep ADR 0021 (local SigLIP semantic change detector) deferred to post-v1.0 production.
>   - Respect all existing privacy, consent, Privacy Pause (Alt+Shift+P), and extension-bound eligibility gates before any local sample is taken.
>
> 2. Screen Picker UX Improvements (getDisplayMedia)
> - Pass selfBrowserSurface: 'exclude' in openScreenShare() so Chrome/Edge users cannot accidentally pick the Fokuslah! timer tab itself (Firefox ignores the hint harmlessly). Do NOT enable surfaceSwitching: 'include' yet to avoid desyncing extension surface-proof verification.
> - Handle user cancellation (NotAllowedError / AbortError) gracefully without showing a red role="alert" error banner; reserve error alerts for real capture/device failures.
>
> 3. Explainable Focus Timeline on Session Summary
> - Render a verdict-only Focus Timeline on the focus session summary page using the existing GET /focus-sessions/:id/screen-checks response (checkedAt, relevance, category, reasonCode) — zero screenshots stored, zero new DB tables or API endpoints required.
> - Localize all SCREEN_REASON_CODES and timeline labels in en, ms, and zh-CN; hide the timeline cleanly when a session has no screen checks.
>
> Unchanged constraints (keep as-is):
> - Keep 960 px max-edge capture (API temporarily accepting <= 1024 px for older clients is fine) and keep reasoning_effort: 'low' on ilmu-glm-* for fast response time.
> - Keep Extension-Bound mode as the primary default; do not add YouTube DOM/content-script hiding, corner masking, or false-positive prompt overrides in v1.
>
> List every impacted doc (business rules, feature specs, ADRs, architecture, ROADMAP), flag any conflicts with PRV-* or ADR 0021/0029, and ask any open questions needed before approval.

## 2. Interpretation and current baseline

- **One scheduler, not another classifier.** Production currently supplies no SigLIP change detector outside loopback; it uses the eligible heartbeat. The production candidate is a pure-JS visual-difference trigger: zero model bytes, no inference, URL, DOM, new dependency or second screen picker. A difference can ask the server to look; neither motion nor a reason code proves a violation. Extension-bound remains primary. Do not open browser-only sampling or uploads as a side effect.
- **Distinguish sample, trigger and dispatch.** On one eligible live stream, probe about every 2 s. Compare against the last accepted visual baseline; track a prospective new stable view for about 2 s. A return to the anchor before settling discards the pending change. A sustained switch requests one `ScreenCadence.change()`, not a JPEG on every sample. Snapshots are approximate: two different views can collide; “frozen” means no *ordinary* change-triggered dispatch, not proof of identical screen contents.
- **Keep existing obligations.** A 64-bit horizontal dHash (8×8 comparisons from 9×8 luminances) alone can miss a dark→light or uniformly lit transition. The requested second measurement is MAE across corresponding 32×18 grayscale block means. In the exact reference detector, frozen requires **both** Hamming distance ≤1 and MAE within a predeclared near-zero tolerance. Do not classify a single ambiguous sample as frozen or upload during transient motion. Learn/validate tolerance on synthetic fixtures, not production images. No scene/brand-specific heuristics. See §3 for the production privacy boundary: a sketch is **not** exact MAE.
- **Picker UX.** Keep the current monitor preference, one live video track, audio off, and existing surface proof. Request `selfBrowserSurface: 'exclude'`; explicitly request `surfaceSwitching: 'exclude'` on implementations that honor it, never `'include'`. These are hints: they cannot hide the app inside an entire shared display or replace proof. A dismissed/denied picker leaves setup or re-share retryable, with neutral accessible status and no red alert; no automatic reprompt or session start. Local invalidation after a picker resolves must stop any stale track. See [Chrome's capture controls](https://developer.chrome.com/docs/web-platform/screen-sharing-controls) and [capture exceptions](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getDisplayMedia#exceptions).
- **Extend the existing timeline, don't create a second one.** The summary already mounts `ScreenTimeline` for SCREEN sessions. Today it shows localized time/relevance, a visible empty state and retry on fetch error. History already contains `checkedAt`, `relevance`, nullable `category` and `reasonCode`, ordered by time then ID. Show a localized ordered list of discrete observations, not an inferred minute-by-minute record. Add a localized categorical explanation and omit absent category. After a **successful empty** result render no timeline, heading or blank card. Keep loading and retry distinct from empty; no fetch for timer-only sessions.
- **Separate the client cap from server compatibility.** On current master BR-SCR-02, §13 and the shared constant are **1024**, not 960. Propose 960 for new outgoing captures, preserve aspect ratio/no upscaling, existing JPEG quality and 400 KB ceiling. Keep the API's ≤1024 ceiling temporarily for existing clients; tighten only when those builds retire. Do not change the existing ILMU GLM `reasoning_effort: 'low'`, prompt, two-observation rule, provider, 600/day quota or history storage. No YouTube content scripts, corner masking, or false-positive overrides.

## 3. Decisions for approval

| # | Question | Recommendation pending requester confirmation |
| --- | --- | --- |
| 1 | Can exact block MAE be a *synthetic evaluation reference* instead of a production retention requirement? | **Yes.** A previous 576-cell ordered luminance grid is a recognizable thumbnail even in volatile RAM. Do not retain it, its equivalent, or an old video frame between real samples. Use exact dHash + MAE only against synthetic paired fixtures. For production evaluate a bounded, per-session non-image sketch that also detects global luminance changes; use only representations formally reviewed as non-reconstructible under BR-SCR-12, including the dHash if retained. Compare its missed transitions and extra triggers against the exact reference. If no reviewed representation meets the target, keep bound production heartbeat-only. Alternative: if bit-for-bit MAE is mandatory, block production detector delivery pending a separate privacy decision; this CR grants no PRV exception. |
| 2 | Is 30–60 s an intended new restriction? | **No:** exercise 30 and 60 s explicitly and preserve valid existing preferences. The current schema accepts positive integer seconds up to 60, default 60; the 5 s dispatch floor and eligibility/busy/backoff gates still apply. Do not postpone a due heartbeat to satisfy the settle guard. Alternative: enforce a new 30 s floor, with explicit migration/compatibility for saved values. |
| 3 | What does “<1 ms” measure? | Target **p95 <1 ms for the comparison kernel**, not an unmeasured cross-browser claim. Separately report screen readback, resize, worker handoff and end-to-end p50/p95 on named minimum-device Chrome, Edge and Firefox, visible and hidden, with camera on/off. If the target must cover capture/readback too, specify this stricter gate before benchmarking. |

### Acquisition error policy

`NotAllowedError` can also mean a browser/enterprise policy denial; `AbortError` is not a reliable “user clicked Cancel” signal. For an ambiguous picker rejection say “Screen not shared” with retry/help; do not blame the user. For a known policy block give actionable guidance. Preserve an accessible error alert for genuine device/capture failure (e.g. unreadable source or no capture source). Do not swallow arbitrary post-acquisition faults because their exception is named AbortError. Target Chrome/Edge behavior and test ignored/unsupported hints in Firefox rather than depending on vendor sniffing.

## 4. Impact analysis

### 4.1 Documents to edit **after approval**, in apply order

| Order | Document(s) and section | Change / ID ownership |
| --- | --- | --- |
| 1 | `docs/product/scope.md` §5 SCREEN | Bound production visual scheduling; deferred semantic model and unchanged exclusions; limits of timeline. |
| 2 | `docs/business/glossary.md`, monitoring terms | Define frozen observation, settle guard and Focus Timeline; distinguish from privacy veto, verdict and violation. |
| 3 | `docs/business/feature-rules.md` §§5, 10, 13 | Revise BR-SCR-01/02/09/12; preserve BR-SCR-03/04/11/14–17 and BR-AI-01. Specify cadence, comparison tolerances/units after evaluation, purge boundaries, 960 capture versus temporary legacy API ceiling. Do not silently introduce a 30 s minimum. |
| 4 | `docs/features/screen-monitoring.md` §§2–11; `docs/features/focus-sessions.md` setup/re-share and summary; `docs/features/README.md` screen row | Extend FR-SCR-01/02/12/14 and AC-SCR-12/13/14; reserve FR-SCR-19 and AC-SCR-21 for picker outcomes, FR-SCR-20 and AC-SCR-22 for summary display. List response fields as **existing**. Preserve AC-SCR-17…20. |
| 5 | Proposed `docs/adr/0031-model-free-screen-change.md`; supersession pointer only in `docs/adr/0021-local-screen-change-worker.md` | Decide bound production representation, thresholds/evidence, JS worker/canvas fallback and failure path. Only the production trigger choice changes; retain localhost SigLIP and ADR 0029 authority. Do not reuse the reverted ADR number. |
| 6 | `docs/architecture/monitoring.md` web worker/pipeline and performance; `docs/architecture/frontend.md` focus feature, i18n and states; `docs/architecture/overview.md` session flow/decision table | Define eligibility-before-probe, transience, cadence ownership and compatibility; picker status and history rendering through the SDK. |
| 7 | `docs/architecture/deployment.md` screen-worker release gate | Distinguish zero-model production bundle from localhost ML assets; no new flag, export, provider or browser permission. |
| 8 | `docs/standards/security.md` §5 PRV-02/03/04/09; `docs/standards/testing.md` browser and capture coverage | Clarify that “RAM only” does not authorize a thumbnail; document representation review and sink checks. Add fake-clock, synthetic fixtures, three-browser/picker, timeline and performance acceptance. Do not relax a PRV rule. |
| 9 | `docs/release/P1-RELEASE-CHECKLIST.md` joint M4/M7 privacy and cross-browser QA | Record minimum-device measurements, cold/warm zero-model checks, working cancel/retry on actual pickers and no sampled private pages. |
| 10 | `docs/ROADMAP.md` M4-03 and joint M4/M7 done-when; `docs/PROJECT_STATE.md` work/status/issues; `docs/CHANGELOG.md` Unreleased | Add follow-up to the historically completed M4-03; record partial timeline and actual 1024 baseline. M4-04 remains pending its own veto gate. No new milestone or Android scope. |

**Checked; no edits expected:** ADR 0029, CR-0019 and CR-0017 are not being reapplied. The existing domain model, DB inventory, REST/SDK contract, realtime events, permissions/lifecycle, analytics, extension rules, AI provider architecture and recipient/retention rules suffice. No new table, migration, endpoint, job, telemetry stream, persisted detector field, consent scope, dependency, human command or agent procedure. Leave historical spike reports and completed-task history intact. At draft time only this file and the CR index change.

### 4.2 Implementation and verification impact (future work only)

| Area | Done when |
| --- | --- |
| Bound host / M4-03 | Plug a local detector into the existing screen host, not a second uploader. Check current consent, session/focus, host/share/surface proof, private/unknown status and Privacy Pause **before each pixel read**, including baseline/probe; recheck generation before emitting or dispatching. Cancel and purge on suppression, pause, revoke, share/binding loss, handoff, navigation/generation change and end. Resume with fresh eligible baseline, not a stale comparison. Do not send frames/hashes to telemetry, storage, extension, remote model or API as detector data. |
| Cadence / BR-SCR-01/04 | Fake clock: eligible initial baseline; frozen sequence suppresses ordinary calls only; due heartbeat fires on frozen and continuous video; expedited confirmation needs a distinct fresh server observation even when frozen. Settle does not restart either deadline. Stable switch once, brief A→B→A none, 5 s minimum gap, one in flight, no backlog/burst. If hidden/throttled, run one eligible due check when scheduled again; do not promise dispatch while suspended, ineligible, awaiting a prior check, in backoff or out of quota. Worker failure degrades to eligible bound heartbeat, **not** browser-only dispatch. |
| Synthetic quality and browser/perf | Test dark→dark, light→light, dark↔light, similarly structured unrelated pages, uniform brightness shifts, cursor/caret/clock noise, scrolling, video, frozen screens, brief and sustained switches. Include difficult collisions and missed changes. Pre-register MAE units, frozen tolerance, significant/settled thresholds, allowed missed changes/extra calls and reference device before blind validation. Report baseline versus candidate; no human-session screenshots. Measure the same build in desktop Chrome, Edge and Firefox (not Chromium as a substitute for all three); zero model/network asset traffic for this detector. Unavailable OffscreenCanvas: exercise bounded transient canvas path, or eligible heartbeat-only if privacy/performance cannot be met. |
| Picker / M4-03 | Verify actual picker options in request-spy tests and native behavior manually across supported browsers. Timer tab exclusion is best-effort, not full-display masking. Cancel/deny at setup and re-share: no red alert, no extra picker, no ready/session state, retry succeeds. Genuine failure: accessible actionable alert. No audio, surface switching, misbound proof or stale track. |
| Timeline / M4-03 | Through the existing owner-scoped SDK history query show localized checked time, relevance, localized category if present, and a short mapped reason. Cover all shared codes: MATCHES_ACTIVITY, DISTRACTION_TARGET_VISIBLE, ENTERTAINMENT_CONTENT, SOCIAL_FEED, UNRELATED_DOCUMENT, BLANK_OR_LOCKED, AMBIGUOUS. Check every mapping and label in en/ms/zh-CN, including empty, loading/error+retry and tied timestamps; no raw codes or invented explanation. Test a SCREEN session with no checks, suppressed checks, and timer-only. Rows are model observations, not violation banners or proof of continuous focus. Owner isolation stays intact. |
| Cross-mode regressions and compatibility | Zero probes in private/incognito/internal/unknown or paused bound state; prove by counting reads as well as POSTs. Alt+Shift+P on the focused session page/supported Mini keeps the same track and timer, drops old work, resumes explicitly; bound disconnect still pauses once. Browser-only share stays unsampled, no uploads or tab signals while M4-04 is gated. New client JPEG max 960/no upscaling; older valid ≤1024 API requests remain accepted during rollout. ILMU GLM requests still send low effort. No live provider run needed for these regressions. |

### 4.3 Conflicts and limits of the evidence

- **PRV-02 / BR-SCR-12:** security §5 allows only a “bounded non-reconstructible worker-RAM derivative”; BR-SCR-12 says “Never cache frames, RGB signatures, thumbnails or reversible encodings.” A 32×18 grayscale layout retained for the next 2 s is still an image. Calling it a hash or clearing it at session end does not solve this. Exact MAE without a previous comparable representation is not the specified algorithm. A conventional dHash may also fingerprint content; no production retention without the scoped review in decision 1. No disk persistence, cross-session reuse or worker-to-host signature output.
- **ADR 0021** says the host “uses heartbeat-only when the local package is absent, too slow, or fails.” The proposed model-free path changes that production selection, not SigLIP staging or provider classification. Do not ship the localhost model. A visually different page is not necessarily distracting; a switch to a visually similar page can be missed.
- **ADR 0029 / BR-SCR-14…17 / PRV-03/04:** a visual change detector is **not** a sensitive-content filter or permission to read pixels. Keep all bound exclusions deterministic before sampling. No extension fallback on disconnect and no new unbound probe, local sample or upload. Privacy Pause is scoped to the focused UI, not a new global hotkey.
- **PRV-07/08/09:** no prompt overrides, additional recipient, retention period or third-party browser request. Reuse existing verdicts only; no screenshots, image derivatives, sensitive categories inferred by a veto, URLs/titles or generated explanations on the summary. Camera/Android/social rules PRV-01/05/06 remain unchanged.
- **Accuracy and timing:** ≤1 changed hash bit plus near-zero block MAE is a heuristic, not certainty. Two ~2 s observations may delay recognition beyond 2 s from the actual switch; OS/browser scheduling and the dispatch gap add latency. “0 MB model” means no detector weights, not zero JS, energy or capture cost. No three-browser performance or detection result is claimed by this draft.

## 5. Application log

Not applied. No implementation, release, model staging, production flag or provider change is authorized by this proposal.
