# CR-0031: Firebase Web signup, auth loading, and password recovery polish

| Field                         | Value                                                                      |
| ----------------------------- | -------------------------------------------------------------------------- |
| Status                        | APPLIED                                                                    |
| Requested by                  | User                                                                       |
| Date                          | 2026-12-05                                                                 |
| Phase                         | P1 (M1-04)                                                                 |
| Type                          | CHANGE_BEHAVIOR                                                            |
| Breaking for implemented code | Firebase Web signup sequence changes; no planned public API contract break |

## 1. Request (verbatim)

> 1. for this sign in below, remove it, it's useless
> 2. after press create account, it will back to the second pic, add a loading page in between to make the user flow more smooth
> 3. thrid pic: remove the accept terms and conditions, move this to when user enter their display name for the first time

Of that original request, this proposal covers item 3. Removing the redundant link and avoiding a sign-in flash were fixed separately.

2026-12-06 additions (verbatim):

> 1. for the loading screen, it should be the same with the user preference. Eg: i choose daylight mode, then my loading screen should be daylight mode too
> 2. for pic 2, the sign in should inside a box, not single one.
> 3. for reset password, is it a bug here? a reset link bring me to here. FOr reset password, it will bring to another page that require to verify their email first, after success, enter the new password.
> 4. if an account doesnt exist request for a reset, output a msg said "this account doesnt ecist" something like this

Clarification for item 3:

> can we makethe 3 after click the verification link, it send the user to a page to enter new password implement by us allign with the theme and style

## 2. Interpretation

- For Firebase Web email/password, Google, and GitHub, remove the Terms checkbox from the initial registration screen. If a verified identity is already linked to an eligible Fokuslah! account, sign in directly without asking for Terms or a name.
- For a new identity, show one **Finish account setup** screen with a required display name, an unchecked current Terms box, and the Terms link. This looks like the first onboarding step, but it is still in the signup flow. Only the explicit submission creates the Fokuslah! account and issues its Web session. Continue to the remaining onboarding steps on success.
- The recommended sequence verifies the provider identity before presenting that combined screen. For email/password, the provider may create a temporary authentication record and send the verification email before application Terms are accepted. A user who abandons this stage has no new Fokuslah! account, JWT, refresh session, or dashboard access. This explicitly changes the CR-0029/CR-0030 order for email verification and requires approval.
- The verified identity must remain bound to the pending flow. Do not turn verification or a same-email match into authorization, and do not automatically create a new account using older pre-redirect consent. If the pending identity expires, is cancelled, or is unavailable after a cross-device verification, require sign-in again before offering the confirmation.
- Do not ask for Terms again from an existing account, including CR-0030 accounts still waiting to save a name. Preserve their current name-step behavior, verified GitHub proof rules, first-party route restrictions, and default-off flags. Legacy signup, Android, and the extension are unchanged.
- **Theme during loading.** Use the same resolved appearance as the auth page for initial and in-flow loading states: respect an explicit Light or Dark choice already saved in this browser, and follow the existing System/default behavior otherwise. Carry that appearance through provider returns, signup handoffs, and email-action documents, including the first visible paint before client hydration. Reuse existing theme tokens and the CSP nonce policy; do not fetch account preferences on a public auth page.
- **Forgot-password layout.** Put the **Sign in** return action below the reset-link submission in a full-width, outlined secondary control that matches the form and existing theme. Keep it a keyboard-accessible navigation link, distinct from the primary **Send password reset link** action, in both request and confirmation states.
- **Password-reset link.** Open the Fokuslah!-built, localized `/[locale]/auth/action` page in the same branded auth layout as Sign in. Show “Checking your reset link…” while validating the one-time code. On success, automatically replace the loader on that page with **Set a new password**, reusing the themed password field, show/hide control, password requirements, and primary action styling. The user enters the password only on this first-party form, never on a provider-hosted screen or in a URL. Access to the valid reset link proves control of the inbox for this reset; do not require a second email, apply a signup-verification code, or change the account's verification status. The signup email verification link remains a separate flow and never opens this form. On success, show confirmation and a way back to Sign in; do not create a session. On an expired, used, or invalid link, offer a new reset request. Preserve existing session-revocation behavior.
- **Reset requests for missing accounts.** Keep the same public confirmation for syntactically valid addresses whether an account exists or not. An explicit “account doesn't exist” response would let someone check who is registered and conflicts with the no-enumeration rule. Improve the generic message with next steps: check spam, check the email address, or try the original sign-in method. Local developers can check fixture accounts in the Auth Emulator UI without adding an app lookup or changing production protections.

## 3. Decisions

| #   | Question                                | Decision                                                                                                             | Decided by |
| --- | --------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ---------- |
| 1   | Where should Terms be shown?            | Alongside the display-name field; not on the initial Firebase Web signup form.                                       | User       |
| 2   | When should the app account be created? | After the combined screen is submitted with valid current Terms and a verified identity. No provisional app session. | User       |
| 3   | Can the provider verify email first?    | Allow a temporary provider authentication record and email verification before the combined screen.                  | User       |
| 4   | Which appearance should progress use?   | Match Light/Dark/System from the current browser from the first visible paint, including a fresh auth document.      | User       |
| 5   | How should Sign in be displayed?        | Full-width outlined secondary link under the reset submission.                                                       | User       |
| 6   | What proves inbox ownership for reset?  | The validated one-time reset link, not a second verification email.                                                  | User       |
| 7   | Reveal whether an account exists?       | Keep public responses indistinguishable; make next steps clearer and use local Emulator UI for fixture diagnostics.  | User       |

## 4. Impact analysis

[CR-0027](./CR-0027-explicit-social-signup.md) permits Terms before a social redirect. [CR-0029](./CR-0029-first-party-email-actions.md) and [CR-0030](./CR-0030-firebase-web-signin-and-onboarding-name.md) require Terms before email verification, and CR-0030 moves the name after app sign-in. This proposal changes those timings for new Firebase Web users only. [ADR 0032](../adr/0032-firebase-web-auth-broker.md) still requires a verified identity and current Terms before creating an active Fokuslah! account.

- **Reset-link diagnosis:** The screenshot shows the Firebase Auth Emulator's developer-only `/emulator/action` endpoint with its placeholder-password response. That is expected for the raw emulator URL, but it does not exercise the app's password form. CR-0029 already requires the exact localized first-party action handler to validate the code before rendering the form. For loopback testing, document and verify a first-party test link built from a fresh emulator-issued reset code, keeping the code in memory where possible and leaving the password out of the URL. `actionCodeSettings.url` is a continuation, not a setting that replaces the email action handler. Reuse the existing Console handler procedure for real-provider qualification; no production Console or release-flag changes under this CR. [Firebase emulator docs](https://firebase.google.com/docs/emulator-suite/connect_auth) · [Custom email action handlers](https://firebase.google.com/docs/auth/custom-email-handler).
- **Theme continuity gap:** The auth top bar currently sets only the in-memory theme store. A full-page return can recreate it with `SYSTEM`. Persist only the browser's appearance choice across auth documents using a first-party theme preference; never store identity or auth state with that choice. Preserve the existing signed-in preference as authoritative on app pages.
- **Account enumeration conflict:** [Auth](../features/auth.md) §3 and FR-AUTH-09 require indistinguishable public recovery responses; AC-AUTH-07 covers unknown addresses. [Security](../standards/security.md) §1 expressly requires no account enumeration. The proposed wording change preserves these requirements rather than introducing an exception, a public lookup, or differences in status or response shape.

### 4.1 Documentation edits after approval

| #   | File                                                                                              | Planned edit                                                                                                                                                                                                                                                                  |
| --- | ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | [Scope](../product/scope.md), [User lifecycle](../business/user-lifecycle.md)                     | Distinguish temporary provider signup from app activation.                                                                                                                                                                                                                    |
| 2   | [Auth](../features/auth.md), [Users](../features/users.md)                                        | Describe the combined form, returning users and resume. Extend AC-AUTH-12 for theme-matched progress, the reset layout and code gating. Preserve FR-AUTH-09, AC-AUTH-07 and existing user-preference rules.                                                                   |
| 3   | [ADR 0032](../adr/0032-firebase-web-auth-broker.md), [Auth architecture](../architecture/auth.md) | Update signup ordering; retain verified identity and session gates and clarify reset link proof versus signup verification.                                                                                                                                                   |
| 4   | [Frontend architecture](../architecture/frontend.md)                                              | Document how the auth shell resolves existing appearance before first paint, without widening CSP.                                                                                                                                                                            |
| 5   | [Deployment](../architecture/deployment.md)                                                       | Add the local first-party reset-link test instructions and distinguish emulator debug URLs, real-provider Action URLs and continuations. Preserve [CR-0028](./CR-0028-local-firebase-auth-emulator.md) and [ADR 0033](../adr/0033-local-firebase-auth-emulator.md) isolation. |
| 6   | [Roadmap](../ROADMAP.md), [Project state](../PROJECT_STATE.md), [Changelog](../CHANGELOG.md)      | Extend M1-04 verification; record status and evidence.                                                                                                                                                                                                                        |

### 4.2 Code and verification impact

- Reuse the existing Web broker signup operation, which accepts a valid name and requires explicit current Terms. The proposal does not require a new app session type, DB migration, or third-party origin. Keep [PRV-09](../standards/security.md) and the existing auth-only provider boundary.
- Extend M1-04 and AC-AUTH-12: test email and social registration, direct returning sign-in, cancellation and expiry, cross-device verification, no session before Terms, and successful first-time setup in en, ms, and zh-CN. Preserve AC-USR-05 for existing CR-0030 users. Repeat local emulator tests and the default-off privacy check.
- In Chromium and Firefox, verify Light and Dark on initial paint and through loading with the opposite OS theme, plus System behavior with no explicit choice. Check localized progress announcements, reduced motion, visual contrast, and keyboard focus on the reset page's secondary button-styled link.
- With the loopback emulator, request a new link and confirm the first-party route shows progress before the password form. Test valid one-use reset through the form, invalid/expired/used/wrong-mode links, and a sign-in with the new password after successful reset. Confirm existing and missing addresses show identical public confirmation and only eligible accounts get mail; check unchanged legacy reset behavior and no app session created by the reset. Keep codes and passwords out of app logs, telemetry, referrers, persistent browser storage, and test artifacts; do not put a password in a URL. No new dependency, API route, schema, or DB migration is planned.

### 4.3 Trade-off

The initial form has less friction, but an abandoned attempt can leave a provider-side authentication record before the user has accepted application Terms. The recommended design avoids issuing a provisional Fokuslah! session or changing access rules for the rest of the app.

Public recovery stays less specific for legitimate users who mistype an address, but it avoids disclosing account membership. The message should give an actionable next step without implying a mail delivery guarantee.

## 5. Application log

- 2026-12-05: Initial signup and Terms proposal.
- 2026-12-06: Added theme-matched loading, a boxed Sign in link, first-party reset-link verification, and clearer non-enumerating recovery copy. Proposed only; no application, specification, or production configuration changes.
- 2026-12-06: Clarified that a valid reset link opens the themed Fokuslah! new-password form directly after the loading state, not a provider screen or the signup verification flow.
- 2026-12-06: Approved for implementation and localhost verification; leave production flags off and do not push or deploy.
- 2026-12-06: Applied the approved scope to the feature, lifecycle, architecture and roadmap docs. Verified on localhost with the demo project in Chromium and Firefox: email signup held the session until name and Terms, reset opened the themed first-party page, the old password and reused link were rejected, and the new password signed in. Simulated Google signup also passed in Chromium, with no unexpected app requests. Real provider and live mail-template qualification remain open; no flags or templates were enabled in production.
- Verification: 397 Web tests passed on the commit candidate. Web lint/typecheck, `pnpm i18n:check` and `pnpm docs:check` passed. An off-flag Chromium preview rendered legacy login with no provider requests; the email-action route returned `404` with `no-store` and `no-referrer`.
