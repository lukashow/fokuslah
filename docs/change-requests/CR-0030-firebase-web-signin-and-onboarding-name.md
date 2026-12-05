# CR-0030: Sign in returning Firebase Web users and collect names in onboarding

| Field                         | Value                                                            |
| ----------------------------- | ---------------------------------------------------------------- |
| Status                        | APPLIED                                                          |
| Requested by                  | User                                                             |
| Date                          | 2026-12-05                                                       |
| Phase                         | P1                                                               |
| Type                          | CHANGE_BEHAVIOR                                                  |
| Breaking for implemented code | No planned contract break; current Firebase Web behavior changes |

## 1. Request (verbatim)

> 1. I want automatically login if an account exist
> 2. dont prompt display name here, prompt after first time sign in/ sign up

> Yes, draft CR-0030 for Firebase Web only. Auto sign in existing users and ask for the display name only during first-time onboarding. Leave legacy signup, Android, and the extension unchanged. Don’t implement or push yet.
>
> Is there any trade-off?

## 2. Interpretation

- Applies only to Firebase-enabled Web email/password, Google, and GitHub. After successful identity verification, an existing eligible Fokuslah! account linked to that Firebase UID gets its normal session from either **Sign in** or **Sign up**. Do not ask for signup Terms or a display name again. Respect existing account-status, pending-deletion, and safe return-destination rules; resume unfinished onboarding as usual.
- Match the verified Firebase UID, not an email address. A same-email account linked to another identity or to legacy password auth stays a conflict. Do not automatically sign in on a typed email, overwrite a profile, link accounts, or disclose account existence to an unauthenticated requester. Wrong credentials, revoked tokens, and unverified identities do not result in a session.
- A new identity explicitly accepts current Terms before Fokuslah! account creation. Keep valid pre-redirect consent on registration, and otherwise show a Terms-only confirmation when signup is needed. For new email/password registrations, keep Terms before requesting verification; for returning credentials, do not use signup-only Terms or new-password validation as a sign-in gate. Keep [CR-0026](./CR-0026-github-verified-email-proof.md) proof and verification behavior unchanged.
- Do not ask for a display name on any Firebase signup screen, including post-redirect and verified-email recovery. Keep [CR-0029](./CR-0029-first-party-email-actions.md) verification, explicit consent, five-minute pending-flow TTL, cancellation, same-browser completion, and immediate cleanup. The new signup intent need not carry a profile name. Cross-device verification without an eligible pending session still requires sign-in to continue.
- After the first successful app session, a new Firebase Web user who has not saved a name sees a display-name step first in onboarding. Save a valid name through the existing owner-scoped profile update. Resume that step if the user leaves without saving; once saved, do not ask again. Existing users keep their saved names and their existing onboarding progress.
- Leave legacy Web signup, Android, and the extension unchanged. Keep release flags default-off and keep [PRV-09](../standards/security.md#5-privacy-of-monitoring-data-product-critical) unchanged. Onboarding uses only the first-party Fokuslah! session and API; it does not load the Firebase SDK or call provider endpoints.

## 3. Decisions

| #   | Question                           | Decision                                                                                                                                                                         | Decided by                 |
| --- | ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| 1   | Which flows change?                | Firebase-enabled Web only; legacy signup, Android, and the extension are unchanged.                                                                                              | User                       |
| 2   | When are existing users signed in? | Directly after verified, already-linked identity and existing account-status checks, including from registration.                                                                | User; guardrails unchanged |
| 3   | When do new users set their name?  | Only in first-time onboarding after app sign-in. Recommend a required, resumable first step using current 2–50 validation.                                                       | Approved 2026-12-05        |
| 4   | How is an unfinished name tracked? | Recommend a persisted completion marker and a neutral server default for an unfinished profile. Never use the email address, email prefix, or provider name as an assigned name. | Approved 2026-12-05        |

## 4. Impact Analysis

Current conflicts: [CR-0025](./CR-0025-firebase-web-auth-broker.md) and [ADR 0032](../adr/0032-firebase-web-auth-broker.md) attach a valid name to Firebase signup; [CR-0027](./CR-0027-explicit-social-signup.md) uses a provider-derived name or an editable name confirmation; [CR-0029](./CR-0029-first-party-email-actions.md) collects and persists a name before verification. Supersede the name timing for Firebase Web, not their identity, Terms, verification, consent lifetime, or cleanup rules. The legacy registration requirements in FR-AUTH-01 remain unchanged.

### 4.1 Documentation edits (in apply order, after approval)

| #   | File and section                                                                  | Edit                                                                                                                   | New or changed IDs               |
| --- | --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| 1   | [Product scope](../product/scope.md), P1 identity                                 | Note Firebase Web returning-session and first-time profile setup behavior.                                             | None                             |
| 2   | [Domain model](../business/domain-model.md), user                                 | Record the pending-name marker and preserve the display-name field invariant.                                          | None                             |
| 3   | [User lifecycle](../business/user-lifecycle.md), §2                               | Add the conditional first onboarding step; preserve activation, account status, deletion, and legacy progression.      | None                             |
| 4   | [Auth](../features/auth.md), broker, routes, and acceptance criteria              | Document UID-based direct sign-in, Terms-only confirmation, nameless Web broker signup, verification and cancellation. | AC-AUTH-12; FR-AUTH-01 unchanged |
| 5   | [Users](../features/users.md), profile API, onboarding UI and acceptance criteria | Specify the marker, save-and-clear behavior, and resume on reload or re-login. Keep the existing shared step enum.     | FR-USR-02, FR-USR-07, AC-USR-05  |
| 6   | [ADR 0032](../adr/0032-firebase-web-auth-broker.md), Decision                     | Add a superseding note for the broker display-name requirement only.                                                   | ADR 0032                         |
| 7   | [Auth architecture](../architecture/auth.md), Web broker                          | Describe signup before name collection, pending-consent compatibility, and app-session-only onboarding.                | None                             |
| 8   | [Database architecture](../architecture/database.md), users table                 | Document the additive marker and defaults for existing rows.                                                           | None                             |
| 9   | [Roadmap](../ROADMAP.md), M1-04                                                   | Extend completion criteria for auth and profile setup; no new work package.                                            | M1-04                            |
| 10  | [Project state](../PROJECT_STATE.md), M1-04 and status log                        | Record applied status and verification when available; keep release gates open.                                        | M1-04                            |
| 11  | [Changelog](../CHANGELOG.md), Unreleased                                          | Record returning sign-in and deferred name collection when implemented.                                                | None                             |

No new vocabulary, limits, permissions, emails, realtime events, jobs, third-party origins, environment variables, or deployment steps are proposed. Previous CRs remain historical; this CR records which requirements it supersedes.

### 4.2 Code and roadmap impact

| Area                 | Impact                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Work packages        | Extend M1-04; reuse M1-03 profile and onboarding components without changing the legacy sequence.                                                                                                                                                                                                                                                                                                                                         |
| Web                  | Distinguish verified returning credentials from new signup on both entry points; use a Terms-only recovery; remove name from new pending state; localize the first onboarding step and errors in en, ms, and zh-CN.                                                                                                                                                                                                                       |
| API and schemas      | Allow omission of the name on Firebase Web broker signup while continuing to accept the existing valid field for older clients. Expose the pending-name state additively in the existing profile response and clear it atomically on an authorized valid profile update. Review the generated contracts and SDKs for compatibility; no new endpoint or Android/extension behavior.                                                        |
| Database             | Proposed additive migration: existing and legacy rows default to name setup not required. Mark only new nameless Firebase registrations as pending. Keep the current non-null display name with a neutral, non-identifying placeholder, identified by the explicit marker rather than by string matching.                                                                                                                                 |
| ADR and dependencies | Amend ADR 0032; no new library, auth transport, provider scope, or CSP allowance.                                                                                                                                                                                                                                                                                                                                                         |
| Done when            | API and browser tests cover verified returning users from both entry points, new and resumed signup for all three providers, no email-only linking, no repeated Terms for returning users, Terms and verification for new users, cancellation and expiry, a one-time resumable name prompt, legacy parity, and no provider traffic from onboarding or other non-auth pages. Repeat default-off and emulator checks in Chrome and Firefox. |

### 4.3 Trade-offs and open points

- **Fewer signup fields, but one more onboarding step.** A required, resumable first step lets users verify and sign in before entering profile data. Some may leave before finishing; do not show the placeholder as if it were their chosen name.
- **A small server and data change.** Making every profile name nullable would ripple through existing clients. Keeping a neutral default and an explicit marker preserves their existing string contract but adds an additive migration and a completion check. Do not backfill existing users into the new step.
- **Two additional paths to verify.** A returning user on the signup page and the account-without-name state must be tested separately. Keep old valid pending flows and older broker requests compatible during rollout; never redeem expired or cancelled Terms or issue a session based only on an email match.
- **Approved 2026-12-05:** implement the required, resumable Firebase Web onboarding step in the local checkout. No push or deployment; all release gates remain unchanged.

## 5. Application Log

| Commit                 | Summary                                                           |
| ---------------------- | ----------------------------------------------------------------- |
| `933cfe5c`             | Apply the approved Firebase Web auth and onboarding requirements. |
| `e6396efa`, `6dc34888` | Widen the Web signup input and add the persisted marker.          |
| `4947dcde`, `3886e782` | Implement broker/profile behavior and regenerate contracts.       |
| `8354d4c5`, `9fb3aab0` | Implement returning sign-in and the resumable Web name step.      |

Local verification: 44 auth and user API e2e tests passed against disposable services, including fresh database migration. The CR-only Web snapshot passed 379 unit tests; two additional name-step tests passed. API and Web lint/typecheck, all three locale checks, and OpenAPI/TypeScript SDK drift checks passed. Six unrelated API preference unit failures reproduce on the unchanged baseline. The browser emulator smoke remains open: the existing Web dev server held Next's local lock and was left running. Real-provider and production rollout checks remain separate.
