# CR-0002: Deliver screen monitoring and browser enforcement together in v1.0

| Field | Value |
|---|---|
| Status | PROPOSED — not approved or applied |
| Requested by | Requester (chat) |
| Date | 2026-12-01 |
| Phase | P1 / v1.0.0 (browser); P2 / v2.0.0 retained for Android |
| Type | CHANGE_BEHAVIOR |
| Breaking for implemented code | No completed WP or released interface identified. Changes planned session-start eligibility. |

## 1. Request (verbatim)

> M4 (Screen Monitoring) and M7 (Browser Extension & Enforcement) should be delivered together instead of splitting them across Phase 1 and Phase 2. Analyze the impact across product/scope.md, ROADMAP.md, features/screen-monitoring.md, features/enforcement.md, and business/feature-rules.md, ask any clarifying questions (e.g., whether all of M7 or only extension tab signals move, and whether the extension is optional or required), and draft a Change Request.

## 2. Interpretation

- Put M4-01…03 and **all five M7 WPs** behind one P1 delivery gate, before M6-06 signs off v1.0. Keep separate owners/tests and existing IDs. “Together” means neither half is accepted as the delivered browser feature without the other; it does not mean one branch, one commit, or starting M4 during M0.
- The extension delivers Chrome/Firefox registration, tab signals, website blocking, daily accountability, unlocks, status and settings. Moving M7 is more than moving its one tab event. M8 Android pairing, native blocking, notification suppression, mobile presence, FCM, Play release and Android-only ACs stay in P2. The P1 phone **camera** companion stays unchanged.
- Match the donor's **extension start-readiness** check, not its data collection or classifier. Screen capture still needs separate, versioned consent; extension installation is not consent and need not enable blocking. Nothing here permits DOM inspection, page titles, URLs/paths, content scripts, thumbnail caches, external model downloads or extra provider recipients.

## 3. Decisions

| Question | Answer / proposed interpretation | Source |
|---|---|---|
| Which joint release? | P1 / v1.0.0. Advancing browser work, not deferring screen monitoring. | User selected P1. |
| Which M7 work? | M7-01 through M7-05, including the server and browser-device registry; M8 stays separate. A signals-only move is not the selected option. | User selected all five. |
| Optional or required? | “just like how it works in the screen monitoring system”. In Screen Activity Analysis at commit `2f8800f`, `useStudySession.ts` blocks Start when `evaluateCompanionReadiness` reports absent, busy in another tab, missing host permission, or rules error. All donor sessions involve capture; it has no timer-only mode from which to infer policy. | User named the reference; verified against its Start handler, not its README. |
| Which Fokuslah! starts are gated? | Only desktop **SCREEN-selected** sessions require a ready extension. Timer-only and camera-only sessions may start without one. In prepare, explain the cause, allow retry or explicit deselection, and do not open the picker, upload a frame or create a SCREEN session until ready. Never silently downgrade the requested session. | User explicitly selected SCREEN-only; prepare/retry details proposed. |
| What if the extension disconnects after Start? | Proposed: keep the focus session and separately consented capture running. Invalidate stale tab evidence, stop allowlist-based skipping, show disconnected/unconfirmed status and recheck on reconnect. Existing applied rules follow their normal offline expiry; no fabricated block, violation or recovery. The existing screen-share-stop/resume flow is unchanged. | Proposed lifecycle behavior, not a user decision or permission to implement. |

## 4. Impact analysis

### 4.1 Documentation edits on approval (in apply order)

| # | File / section | Current conflict and proposed edit |
|---|---|---|
| 1 | [Product scope](../product/scope.md), P1 §§3, 5; P2 §§1–2 | P1 has “Screen Content Monitoring”, but “Browser Extensions” sits under P2. Put Chrome/Firefox signals, both website-blocking modes and the chosen start condition in P1. Keep Android and “no native Android screen monitoring” unchanged. Align [user journeys](../product/user-journeys.md) onboarding/preparation. |
| 2 | [Glossary](../business/glossary.md) §§2, 5; [domain model](../business/domain-model.md) §§3, 4, 7 | Separate browser device/intercept, allowlist, override and target flags from Android/mobile-presence phase labels. Keep one model for each entity, no duplicate P1/P2 tables or redefined “focus time”. |
| 3 | [Feature rules](../business/feature-rules.md) §§1–6, 8–10, 12 | BR-MON-13 explicitly says “DISTRACTING_SITE (P2)”; BR-SCR-09 says “(P2)”; §8 places enforcement in P2. Move browser portions of BR-ENF-01…04, 07…10, 12 and BR-GOAL-06's goal-deletion effect; leave BR-ENF-05/06/11 and Android-only ack handling in P2. Add proposed BR-SCR-10 for the start gate after approval. Keep BR-GEN-06, thresholds, quotas, locks, clock and dedupe limits unchanged. |
| 4 | [Permissions](../business/permissions.md) §§2–4; [user lifecycle](../business/user-lifecycle.md) onboarding; [notifications](../business/notifications.md) catalog | Advance browser registration, settings and install prompt only. Installation remains skippable at onboarding; server verifies owner/device/session identity. No Android pairing or lockdown-failed notification for a missing desktop extension. |
| 5 | [Screen monitoring](../features/screen-monitoring.md) header, §§2–4, 7–11 | Replace “P2 (extension tab signals)”. FR-SCR-08 / AC-SCR-08 and domain-only relay/allowlist skipping are P1. Specify readiness, consent, disconnect/reconnect, and how to proceed without SCREEN (proposed FR-SCR-10 / AC-SCR-10). Keep FR-SCR-01…07/09 and AC-SCR-01…07/09. No second classifier. |
| 6 | [Enforcement](../features/enforcement.md) header, §§2–10 | Header says “P2”. Split web/shared delivery from Android in each mixed requirement. P1: server state/version/expiry, focus and daily locks, list strategy, web intercepts, ack/unlock, Firefox permissions and blocking settings. P2: Android app rules, FCM delivery, notification suppression, lockdown QR. Distinguish “ready to start” from “rules applied”: UI must not report active enforcement without evidence. |
| 7 | [Device pairing](../features/device-pairing.md), [focus sessions](../features/focus-sessions.md), [users](../features/users.md), [analytics](../features/analytics.md), [admin](../features/admin.md), [feature map](../features/README.md) | Move browser registration/revocation (FR-DEV-05 / AC-DEV-06), popup, readiness flow, browser allowlist presets and AC-USR-04's daily-lock side effect. Retain role and public/private boundaries, optional onboarding, and M8 parity. Reflect P1 browser support in the platform matrix. |
| 8 | [ADR 0011](../adr/0011-ai-provider-abstraction.md), Decision; [ADR 0012](../adr/0012-extension-wxt.md) | ADR 0011 explicitly says “Phase 2 adds active-tab domain signals”. Propose a new ADR superseding **that timing decision only**, for separate approval. Retain the AI provider abstraction, hybrid design and WXT decision; no new dependency or stack replacement. |
| 9 | [Architecture overview](../architecture/overview.md), [extension](../architecture/extension.md) §§3–8, [realtime](../architecture/realtime.md) §5, [monitoring](../architecture/monitoring.md) §2, [API](../architecture/api.md) jobs, [database](../architecture/database.md) §3 | Advance browser WXT/auth/registration, domain relay, state push/ack, enforcement refresh, browser data and P1 tables/seeds. Register once per installation and route tab domain only to the same owner's current host, not all clients in a session room. Preserve Android state shape where shared; unavailable Android rows/actions remain inaccessible. |
| 10 | [Deployment](../architecture/deployment.md) §§4–5; [security](../standards/security.md) §§5, 9; [testing](../standards/testing.md); release checklists | Split the currently coarse `FEATURE_ENFORCEMENT` rollout: propose a default-off browser release gate covering browser surfaces; keep Android behind the existing P2 gate. Scope shared endpoints by device/platform, not just by route. Update extension CORS allowlist, CI packaging, store readiness, Firefox manual QA and PRV-04's phase label. No relaxation of PRV-01…09. No flag toggles, tags or publishing in this CR. |
| 11 | [Roadmap](../ROADMAP.md) phase table, M0-04/08, M4, M6-06, M7, M8-04 | Today “P1 … M0–M6” / “P2 … M7–M8”; M7-04 owns AC-SCR-08. List the M7 rows alongside M4 in P1, retain IDs, and make the joint gate a prerequisite for M5 and M6-06. Prepare browser DB/CI by that gate. M8-04 remains the Android v2 release. |
| 12 | [Project state](../PROJECT_STATE.md), [changelog](../CHANGELOG.md), [agent instructions](../../AGENTS.md) and contributor release instructions | Record scope, not completion. To keep stable WP IDs, change “lowest-numbered” default selection in the roadmap and orientation/implementation skills to **first eligible WP in documented delivery order**; otherwise automation would pick M5 before M7. Align canonical/mirrored release checklists for browser e2e in P1. Human release permissions stay unchanged. |

### 4.2 Code, roadmap and acceptance impact

| Work | Done when (proposed joint P1 gate) |
|---|---|
| M4-01, M4-02, M4-03 | Mock and one approved real provider configurable; quota tests pass; targets/admin AC-SCR-07 and AC-ADM-01…05 pass; capture, violations, request privacy, failure charging and multi-task prompt AC-SCR-01…06/09 pass. Keep API/mock tests independent of installing an extension; integrated SCREEN-start tests exercise readiness. |
| M7-01, M7-02 | Server computes browser state after session/goal/setting changes, including offline expiry and unlocks: AC-ENF-01/05…08. Browser installation registration, presence and revocation pass AC-DEV-06. AC-ENF-01 retains all pure shared vectors, including Android intersections/system-critical apps; a browser-only subset is not a pass. Those tests do not release Android clients, endpoints or FCM. |
| M7-03, M7-04, M7-05 | Built Chromium extension passes blocking/unblocking AC-ENF-02…04; Firefox permissions/install/revoke manually verified. Domain change → host → normal grace → DISTRACTING_SITE passes AC-SCR-08. Playwright verifies blocking settings/device status. Package both browser builds for the human release review. |
| Joint end-to-end gate | Verify missing/busy/denied/error → no SCREEN start or upload; ready → one start; timer-only and camera-only → start without extension. Disconnect/reconnect must produce no stale evidence or false blocking status. No URL, path, title, content or frame in extension events/logs. Proposed privacy test: no tab-monitoring event for wrong user, revoked consent, inactive session, or SCREEN deselected even with prior consent and the extension installed. Separately enabled local blocking and specified intercept reporting still work. Verify the second qualifying AI check, normal tab grace and allowlist skip only if unchanged since the last RELEVANT result. |
| Accounting and flags | SCREEN_IRRELEVANT and DISTRACTING_SITE are violations; overlap counts once (BR-PRD-03). BLOCKED_SITE is a zero-duration intercept, not a violation. A focus lock can block during a break; it creates no violation time. Browser flag off hides unreleased surfaces and gated routes return 404 FEATURE_DISABLED; browser on + Android off exposes no mobile action or readiness requirement. |
| M8 and release ownership | Android-specific AC-DEV-03, AC-AND-01…04 and AC-ENF-09/10 remain M8 gates. Neither browser tests nor v1 sign-off marks M8 done. Humans own release flags, store publication and tags. |

**Sequencing and cost.** All affected WPs are Not started; [Active Work](../PROJECT_STATE.md) is empty. M0-01 remains next. Retain M1 auth/consent, M2 sessions/host/goals and M3 monitoring as prerequisites. M4-02 supplies targets to M7-01; M7-02 supplies browser identity to M7-03; M4-03 and M7-03 meet at M7-04 and the joint acceptance run. M7-05 follows state + registry + extension. M4/M7 internal work can run in parallel once its prerequisites exist. A late browser review or failed browser gate now delays **v1.0**, not just v2.0.

**Compatibility.** No released API/DB migration to undo. Existing web API, realtime and table shapes primarily change *availability*. A server-enforced readiness failure at session creation may require a new documented error in schema/SDK and must distinguish browser installations on the same account. Settle that contract before implementing; do not trust a UI boolean. No production flags or documents of authority change merely by proposing this CR.

### 4.3 Risks and points for approval

- The SCREEN-only start boundary is decided. Approve the proposed mid-session disconnect policy and the separation of optional blocking from monitoring telemetry. Installation alone, an old heartbeat or a different browser's registration must not attest readiness. Reuse the registered browser installation, authenticated presence and acknowledgments; do not copy the donor's page bridge.
- Agree the browser/Android release gate design and ADR timing supersession before code depends on either. The broader option of requiring an extension for all desktop sessions would change unmonitored/camera-only onboarding and accessibility; it is not inferred from the donor.
- Budget store review and a Firefox permission-denial/recovery run inside the v1 schedule. Preserve fail-open expiry for already-applied rules, the existing versioned screen consent and immediate stop on revocation.

## 5. Application log

Not applied. No decisions in this proposal supersede the current specs until explicit approval and the apply-change workflow.

Draft validation: `pnpm docs:check` — 145 files, 0 errors, 1 existing terminology warning in the root README. Dependency auto-install was disabled for this documentation-only check.
