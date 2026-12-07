# Change Requests (CR)

A change request records **why and how a requirement changed**. It is the bridge between a new idea from the team and consistent updates across product, business, feature, and architecture docs.

- CR files are **history**, not authority. Once applied, the edited docs are the source of truth.
- Every behavior change to `docs/product`, `docs/business`, or `docs/features` goes through a CR (see `docs/standards/documentation.md` §4).

## Lifecycle

| Status                    | Meaning                                                  | Who moves it                                           |
| ------------------------- | -------------------------------------------------------- | ------------------------------------------------------ |
| `DRAFT`                   | Agent is analyzing; questions open                       | Agent                                                  |
| `PROPOSED`                | Impact analysis complete; waiting for approval           | Agent                                                  |
| `APPROVED`                | User approved (optionally with edits)                    | User (or agent recording the user's explicit approval) |
| `APPLIED`                 | All listed doc edits committed; `pnpm docs:check` passes | Agent                                                  |
| `REJECTED` / `SUPERSEDED` | Not pursued / replaced by another CR                     | User                                                   |

## Files

- Name: `CR-<NNNN>-<kebab-slug>.md`, numbered sequentially (`CR-0001-…`).
- Start from [`_template.md`](./_template.md).
- Commits applying a CR use the trailer `Refs: CR-<NNNN>`.

## Index

| CR                                                          | Title                                                                               | Status   | Phase                      | Date       |
| ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | -------- | -------------------------- | ---------- |
| [CR-0001](./CR-0001-habit-schedules-streak-wall-session.md) | Habit schedules, streak wall, and in-session habits (incl. monthly cadence)         | APPLIED  | P1                         | 2026-11-30 |
| [CR-0002](./CR-0002-joint-screen-and-browser-delivery.md)   | Joint screen monitoring and browser enforcement delivery for v1.0                   | APPLIED  | P1 (browser); P2 (Android) | 2026-12-01 |
| [CR-0003](./CR-0003-adaptive-screen-monitoring.md)          | Change-driven screen checks and consented browser assistance                        | APPLIED  | P1 (joint M4/M7)           | 2026-12-01 |
| [CR-0004](./CR-0004-study-room-voting-breakouts-chooser.md) | Study room voting, polls, breakout groups, random chooser                           | PROPOSED | P4                         | 2026-12-01 |
| [CR-0005](./CR-0005-smtp-mode-real-server.md)               | Configurable real SMTP for transactional email (dev flag, Mailpit stays test-only)  | PROPOSED | P1                         | 2026-12-01 |
| [CR-0006](./CR-0006-auth-endpoint-status-exemptions.md)     | Enumerate the auth endpoints exempt from account-status gates                       | APPLIED  | P1                         | 2026-12-01 |
| [CR-0007](./CR-0007-notification-dedupe-window.md)          | Bound NR-02 dedupe for notifications without an in-app record                       | APPLIED  | P1                         | 2026-12-01 |
| [CR-0008](./CR-0008-dedicated-test-redis.md)                | Disposable Dockerized Redis for automated suites                                    | APPLIED  | P1                         | 2026-12-01 |
| [CR-0009](./CR-0009-defer-ac-anl-08-large-task-clause.md)   | Defer the large-task clause of AC-ANL-08 to P3                                      | APPLIED  | P1 → P3                    | 2026-12-01 |
| [CR-0010](./CR-0010-android-companion.md)                   | Expand the Phase 2 Android companion                                                | APPLIED  | P2 (M14 extras)            | 2026-12-01 |
| [CR-0011](./CR-0011-calendar-import-ocr-milestones.md)      | Timetable import, OCR assignment briefs and planner milestones                      | APPLIED  | P3 (joint v3.0 release)    | 2026-12-01 |
| [CR-0012](./CR-0012-hand-activity-monitoring.md)            | Hand activity monitoring from the prototype, with reusable phone-camera calibration | APPLIED  | P1 (M3)                    | 2026-12-01 |
| [CR-0013](./CR-0013-android-hand-companion.md)              | Android app as the hand-detection companion, with M8 delivered in Phase 1           | APPLIED  | P1 (M3, M8); P2 extras     | 2026-12-01 |
| [CR-0014](./CR-0014-android-p1-p2-reconciliation.md)        | Keep the P1 Android companion and restore the P2 extras                             | APPLIED  | P1 (M3, M8); P2 (M14)      | 2026-12-02 |
| [CR-0015](./CR-0015-correct-ac-cal-02-dst-fixture.md)       | Correct the AC-CAL-02 spring-DST fixture                                            | APPLIED  | P1 (M5)                    | 2026-12-02 |
| [CR-0015](./CR-0015-browser-registration-foundation.md)     | Bring shared device registration forward for M7-02                                  | APPLIED  | P1 (M7-02, M8-02)          | 2026-12-02 |
| [CR-0016](./CR-0016-browser-registration-lifecycle.md)      | Preserve a browser installation's live binding and revocation                       | APPLIED  | P1 (M7-02)                 | 2026-12-02 |
| [CR-0017](./CR-0017-ilmu-vision-provider.md)                | Add server-side ILMU Vision for screen relevance                                    | APPLIED  | P1 (M4-01)                 | 2026-12-02 |
| [CR-0018](./CR-0018-extension-launcher.md)                  | Make the extension popup a launcher with local permission and privacy controls      | APPLIED  | P1 (M7-03)                 | 2026-12-02 |
| [CR-0019](./CR-0019-browser-only-screen.md) | Optional browser-only SCREEN and Privacy Pause | APPLIED | P1 (M4/M7) | 2026-12-03 |
| [CR-0020](./CR-0020-task-hierarchy-subtask-deadlines.md)    | Task subtasks, hierarchical deadlines, and the unified task/planner model           | APPLIED  | P1 (M6-07); P3 re-spec     | 2026-12-03 |
| [CR-0021](./CR-0021-visual-change-picker-timeline.md)       | Model-free visual change checks, quieter sharing, and an explainable Focus Timeline | APPLIED  | P1 (M4)                    | 2026-12-03 |
| [CR-0022](./CR-0022-authenticated-rate-limit-relaxation.md) | Authenticated rate-limit relaxation (no throttle on reads, 2x on writes and socket events) | APPLIED  | P1                         | 2026-12-03 |
| [CR-0023](./CR-0023-simplified-screen-share-setup.md)       | Simplified direct screen-share setup with extension binding behind a flag           | APPLIED  | P1 (M4)                    | 2026-12-04 |
| [CR-0024](./CR-0024-decouple-screen-from-extension.md)      | Decouple screen monitoring from the extension entirely (remove binding, tab signals and enrichment) | APPLIED  | P1 (M4/M7)                 | 2026-12-04 |
| [CR-0025](./CR-0025-firebase-web-auth-broker.md) | Firebase Web authentication broker | APPLIED | P1 (M1-04) | 2026-12-04 |
| [CR-0026](./CR-0026-github-verified-email-proof.md) | Verified GitHub primary email and explicit signup recovery | APPLIED | P1 (M1-04) | 2026-12-05 |
| [CR-0027](./CR-0027-explicit-social-signup.md) | Explicit social signup before provider redirect | APPLIED | P1 (M1-04) | 2026-12-05 |
| [CR-0028](./CR-0028-local-firebase-auth-emulator.md) | Local Firebase Auth Emulator | APPLIED | P1 (M1-04) | 2026-12-05 |
| [CR-0029](./CR-0029-first-party-email-actions.md) | First-party email actions and smoother Web auth returns | APPLIED | P1 (M1-04) | 2026-12-05 |
| [CR-0030](./CR-0030-firebase-web-signin-and-onboarding-name.md) | Returning Firebase Web sign-in and first-time onboarding display name | APPLIED | P1 (M1-04) | 2026-12-05 |
| [CR-0031](./CR-0031-firebase-web-name-and-terms-confirmation.md) | Firebase Web signup, auth loading, and password recovery polish | APPLIED | P1 (M1-04) | 2026-12-05 |
| [CR-0032](./CR-0032-auth-onboarding-integration.md) | Integrate redesigned onboarding with Firebase Web auth | APPLIED | P1 (M1-03, M1-04) | 2026-12-06 |
| [CR-0033](./CR-0033-link-web-sign-in-methods.md) | Link Web sign-in methods to one Fokuslah! account | APPLIED | P1 (M1-04) | 2026-12-06 |
| [CR-0034](./CR-0034-account-settings.md) | Add an Account page to Web Settings | APPLIED | P1 (M1-04, M6-05) | 2026-12-06 |
| [CR-0035](./CR-0035-account-profile-and-linking.md)              | Refresh the Web Account profile and simplify sign-in linking                                        | APPLIED  | P1 (M1-04, M6-05)          | 2026-12-06 |
| [CR-0036](./CR-0036-reuse-recent-web-sign-in-proof.md) | Reuse recent Web sign-in proof for all linking methods | APPROVED | P1 (M1-04) | 2026-12-06 |
| [CR-0037](./CR-0037-retire-legacy-web-login-entry.md) | Retire the separate legacy Web login entry when the broker is enabled | APPLIED | P1 (M1-04) | 2026-12-06 |
| [CR-0038](./CR-0038-link-from-web-sign-in.md) | Complete account linking from Web sign-in after proving both methods | APPROVED | P1 (M1-04) | 2026-12-06 |
| [CR-0039](./CR-0039-extension-login-token.md) | 8-character one-time extension login token on `/auth/login` | APPLIED | P1 (M1-04, M7) | 2026-12-06 |
| [CR-0040](./CR-0040-google-account-password-setup.md) | Independent Web sign-in and signup with verified account linking | APPROVED | P1 (M1-04) | 2026-12-07 |
| [CR-0041](./CR-0041-resume-web-sign-in-after-mailbox-confirmation.md) | Resume Web sign-in after mailbox confirmation | APPROVED | P1 (M1-04) | 2026-12-07 |
| [CR-0042](./CR-0042-email-first-web-sign-in.md) | Email-only Web sign-in and a shared registration verification screen | APPROVED | P1 (M1-04) | 2026-12-07 |
| [CR-0043](./CR-0043-production-mailbox-password-setup.md) | Production password setup and mailbox-confirmed Web linking | APPROVED | P1 (M1-04) | 2026-12-07 |
| [CR-0044](./CR-0044-register-only-web-password.md) | Keep the password field on Web Register only | APPLIED | P1 (M1-04) | 2026-12-07 |
| [CR-0046](./CR-0046-web-email-and-sign-in-token.md) | One shared permanent sign-in token for Web and Extension | APPLIED | P1 (M1-04, M7) | 2026-12-07 |
| [CR-0047](./CR-0047-retire-legacy-password-auth.md) | Retire legacy password sign-in | APPROVED | P1 (M1-04, Extension, Android) | 2026-12-07 |
| [CR-0048](./CR-0048-default-browser-focus-mode.md) | Enable browser Focus Mode by default | APPLIED | P1 (M7) | 2026-12-07 |
| [CR-0049](./CR-0049-task-details-ai-suggestions.md) | Use task details in Web AI suggestions | APPLIED | P1 (M2-02, M2-03, M2-04) | 2026-12-07 |
| [CR-0051](./CR-0051-browser-blocking-and-ready-focus-defaults.md) | Automatic browser blocking and ready Focus defaults | APPLIED | P1 (M2, M3, M4, M7, M8) | 2026-12-08 |
| [CR-0052](./CR-0052-focus-shortcuts-and-onboarding-blocking.md) | Focus shortcuts and onboarding blocking presets | APPLIED | P1 (Web onboarding, M2, M7) | 2026-12-08 |
