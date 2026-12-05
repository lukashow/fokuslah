# CR-0031: Combine the Firebase Web display-name and Terms confirmation

| Field                         | Value                                                                      |
| ----------------------------- | -------------------------------------------------------------------------- |
| Status                        | PROPOSED                                                                   |
| Requested by                  | User                                                                       |
| Date                          | 2026-12-05                                                                 |
| Phase                         | P1 (M1-04)                                                                 |
| Type                          | CHANGE_BEHAVIOR                                                            |
| Breaking for implemented code | Firebase Web signup sequence changes; no planned public API contract break |

## 1. Request (verbatim)

> 1. for this sign in below, remove it, it's useless
> 2. after press create account, it will back to the second pic, add a loading page in between to make the user flow more smooth
> 3. thrid pic: remove the accept terms and conditions, move this to when user enter their display name for the first time

This proposal covers item 3. Removing the redundant link and avoiding a sign-in flash do not change when Terms are required and are addressed separately.

## 2. Interpretation

- For Firebase Web email/password, Google, and GitHub, remove the Terms checkbox from the initial registration screen. If a verified identity is already linked to an eligible Fokuslah! account, sign in directly without asking for Terms or a name.
- For a new identity, show one **Finish account setup** screen with a required display name, an unchecked current Terms box, and the Terms link. This looks like the first onboarding step, but it is still in the signup flow. Only the explicit submission creates the Fokuslah! account and issues its Web session. Continue to the remaining onboarding steps on success.
- The recommended sequence verifies the provider identity before presenting that combined screen. For email/password, the provider may create a temporary authentication record and send the verification email before application Terms are accepted. A user who abandons this stage has no new Fokuslah! account, JWT, refresh session, or dashboard access. This explicitly changes the CR-0029/CR-0030 order for email verification and requires approval.
- The verified identity must remain bound to the pending flow. Do not turn verification or a same-email match into authorization, and do not automatically create a new account using older pre-redirect consent. If the pending identity expires, is cancelled, or is unavailable after a cross-device verification, require sign-in again before offering the confirmation.
- Do not ask for Terms again from an existing account, including CR-0030 accounts still waiting to save a name. Preserve their current name-step behavior, verified GitHub proof rules, first-party route restrictions, and default-off flags. Legacy signup, Android, and the extension are unchanged.

## 3. Decisions

| #   | Question                                | Decision                                                                                                             | Decided by |
| --- | --------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ---------- |
| 1   | Where should Terms be shown?            | Alongside the display-name field; not on the initial Firebase Web signup form.                                       | User       |
| 2   | When should the app account be created? | After the combined screen is submitted with valid current Terms and a verified identity. No provisional app session. | Proposed   |
| 3   | Can the provider verify email first?    | Allow a temporary provider authentication record and email verification before the combined screen.                  | Proposed   |

## 4. Impact analysis

[CR-0027](./CR-0027-explicit-social-signup.md) permits Terms before a social redirect. [CR-0029](./CR-0029-first-party-email-actions.md) and [CR-0030](./CR-0030-firebase-web-signin-and-onboarding-name.md) require Terms before email verification, and CR-0030 moves the name after app sign-in. This proposal changes those timings for new Firebase Web users only. [ADR 0032](../adr/0032-firebase-web-auth-broker.md) still requires a verified identity and current Terms before creating an active Fokuslah! account.

### 4.1 Documentation edits after approval

| #   | File                                                                                              | Planned edit                                                    |
| --- | ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| 1   | [Scope](../product/scope.md), [User lifecycle](../business/user-lifecycle.md)                     | Distinguish temporary provider signup from app activation.      |
| 2   | [Auth](../features/auth.md), [Users](../features/users.md)                                        | Describe the combined form, returning users, resume, and tests. |
| 3   | [ADR 0032](../adr/0032-firebase-web-auth-broker.md), [Auth architecture](../architecture/auth.md) | Update ordering; retain verified identity and session gates.    |
| 4   | [Roadmap](../ROADMAP.md), [Project state](../PROJECT_STATE.md), [Changelog](../CHANGELOG.md)      | Extend M1-04 verification; record status and evidence.          |

### 4.2 Code and verification impact

- Reuse the existing Web broker signup operation, which accepts a valid name and requires explicit current Terms. The proposal does not require a new app session type, DB migration, or third-party origin. Keep [PRV-09](../standards/security.md) and the existing auth-only provider boundary.
- Extend M1-04 and AC-AUTH-12: test email and social registration, direct returning sign-in, cancellation and expiry, cross-device verification, no session before Terms, and successful first-time setup in en, ms, and zh-CN. Preserve AC-USR-05 for existing CR-0030 users. Repeat local emulator tests and the default-off privacy check.

### 4.3 Trade-off

The initial form has less friction, but an abandoned attempt can leave a provider-side authentication record before the user has accepted application Terms. The recommended design avoids issuing a provisional Fokuslah! session or changing access rules for the rest of the app.

## 5. Application log

Proposed only. No change to Terms timing until the proposed sequence is approved.
