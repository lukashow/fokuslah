# CR-0052: Focus shortcuts and onboarding blocking presets

| Field | Value |
| --- | --- |
| Status | APPLIED |
| Requested by | Project requester |
| Date | 2026-12-08 |
| Phase | P1 (Web onboarding, M2, M7; M8 if Android behavior changes) |
| Type | NEW_FEATURE · CHANGE_BEHAVIOR |
| Breaking for implemented code | No breaking contract proposed; phone timing decision pending |

## 1. Request (verbatim)

> pic1:
> For the active focus session window, there is a 10 seconds preparation dialog. Add a button to "I'm ready. Start directly."
> The "scene background" widget on the active focus session, come with a button with "shuffle icon" writing "help me to pick one"
>
> And then after the app, extension setup which is about the 5 proctoring methods in onboarding section, after it add a new section. This session is about blocking websites. it comes with a title with I want to block three dots, follow by 5 items in each category for example games social Media videos streaming etc. user will choose to take all of it or selectively take what they want to block it gives a preset of websites that should be blacklisted. Come a small tip that you can always adjust this  at settings page all the time.
> Below it another small section below it about I want to block my phone... Follow by two options one is during my focus section or after I completed all my tasks that day, default choose the first one

## 2. Proposed behavior

- In the active session's preparation dialog, **I'm ready. Start directly.** ends only the preparation wait and resumes the session through the same path as countdown expiry. Keep the 10-second default, extension and quit actions, and all existing setup and permission requirements. Clicking near expiry must not resume twice.
- In **Scene background**, **Help me to pick one** uses the shuffle icon and picks a different available first-party background using the usual selection path. Disable the button if there is no alternative. Do not pick a saved YouTube URL or open a new permission prompt or external request. Preserve reduced-motion behavior.
- Immediately after app and extension setup, before privacy review, add a **Blocking preferences** step. **I want to block…** shows five example domains per category, based on the existing Games, Social Media, Video & Streaming, News, and Shopping presets. Provide select-all and individual choices; start with none selected on first visit. Keep draft selection on Back and let users continue with none. Show a tip: “You can change these anytime in Settings → App & Website Blocking.”
- On Continue, copy only selected domains into the signed-in user's website distraction list, using existing domain normalization and limits. Do not duplicate entries, remove anything on Back/revisit, reset custom rules, change an existing allowlist strategy, or change when the browser locks apply. Existing extension and permission gates still apply.
- On that step, **I want to block my phone…** offers **During my focus session** as the initial display choice if there is no saved preference. The second option is **Until I reach my daily focus goal**. This is the existing productive-minutes policy, not task completion. Do not grant permissions, start capture, override saved choices from a mount, or enable Android enforcement when the flag or device capability is unavailable. Continue only saves the user's confirmed preference; normal configured Android apps, permissions, and unlocks still apply.

## 3. Decisions

| Question | Decision | Decided by |
| --- | --- | --- |
| When should the second phone option block? | Approved: **Until I reach my daily focus goal**, using existing productive minutes and local-day behavior. | Requester |
| How to handle existing users? | Preserve stored choices and completed onboarding. Opening this step alone writes nothing. If a saved browser strategy is Allowlist, display that the new entries do not replace it; preserve the strategy. | Proposed |
| Which catalog supplies domains? | Reuse the first-party admin-managed distraction-site presets. Expand existing defaults to five examples per category; do not overwrite custom admin presets or create a second catalog. | Proposed |

## 4. Impact Analysis

### 4.1 Documentation edits (in apply order)

| File & section | Edit | New/changed IDs |
| --- | --- | --- |
| `docs/product/scope.md` | Define the P1 onboarding and active Focus additions. | — |
| `docs/business/feature-rules.md` | Document explicit readiness, first-party shuffle, target copy semantics, and any approved phone rule. BR-ENF-02/05 remain unchanged if the existing daily goal is used. | Relevant session, ambience and enforcement rules |
| `docs/features/focus-sessions.md` §3 and acceptance | Replace “only after the countdown reaches zero” with expiry **or** explicit ready, while preserving setup, pause, extension and quit. | AC-SES-18 proposed |
| `docs/features/productivity-tools.md` §Ambience | Document the next-scene selection and exclusions. | FR-TLS-19, AC-TLS-20 proposed |
| `docs/features/users.md` §Onboarding | Update the six-step flow to seven and specify resume, Back, skip and saved side effects. | FR-USR-16, AC-USR-13 proposed |
| `docs/features/enforcement.md` §Flow and presets | Specify onboarding copy, the Settings tip and the chosen phone policy. | FR-ENF-11, AC-ENF-16 proposed |
| `docs/features/android-app.md`, `docs/architecture/android.md` | Update only if a new Android policy is approved; maintain permissions and system-critical exceptions. | Conditional |
| `docs/ROADMAP.md`, `docs/PROJECT_STATE.md`, `docs/CHANGELOG.md` | Track the follow-up work and acceptance. | — |

### 4.2 Code & roadmap impact

| Area | Impact |
| --- | --- |
| Work packages | Onboarding, M2 Focus, M7 browser enforcement; M8 only for new Android policy. |
| Server and contracts | Reuse the current session transition, media catalog, preset and owner-scoped enforcement paths if supported. Review stored step IDs and completed onboarding before inserting a step; no destructive migration or breaking API change is proposed. |
| Dependencies / ADR | No new dependency or capture behavior proposed. Reassess architecture if task-based Android enforcement is selected. |

### 4.3 Risks & open points

- If task completion is selected, settle what counts as today's task (due vs. scheduled, overdue, reopened), what happens on days with no tasks, when a lock clears/re-arms, and how Android behaves offline before implementation. Do not map work completion to productive minutes silently.
- Verify locally: ready vs. expiry (including a race), extension and quit, deterministic shuffle/exclusions and reduced motion, onboarding sequence/back/resume, select-all and individual saves, duplicates and existing rules, and capability-off paths. Verify permission/capture is not started by entering the new step. Test the accepted phone policy separately.

## 5. Application Log

Approved on 2026-12-08. Applied locally. Web and API unit checks, the users API e2e suite, the production-mode Web build and both Android flavor compiles passed. No rollout. Existing website preset rows are expanded by a controlled seed rerun only when the original items are unchanged. For Android, build capability is declared on device registration; older apps do not report the capability, and enabling a preference does not grant permissions.
