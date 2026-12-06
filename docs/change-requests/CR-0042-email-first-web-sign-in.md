# CR-0042: Email-only Web sign-in and a shared registration verification screen

| Field | Value |
| --- | --- |
| Status | APPROVED |
| Requested by | Requester |
| Date | 2026-12-07 |
| Phase | P1 (M1-04) |
| Type | CHANGE_BEHAVIOR |
| Breaking for implemented code | Changes the Web form behind an opt-in flag; existing passwords and API contracts stay intact |

## 1. Request (verbatim)

> last quick change, for sign in page, remove the password, that means only email is enter for sign in page.
>
> for register page, password and email still needed, but if the email is already registered using github or email, it will redirect to the verification page.
>
> This is to improve user flow

## 2. Interpretation

- The Web sign-in form asks for email only, then shows a neutral **Check your inbox** screen. A short-lived, one-time link allows an eligible existing user to sign in after explicit confirmation. Google and GitHub buttons stay available.
- The Web register form still requires email and password. Both new and already-registered addresses proceed to the same neutral verification screen. An eligible existing address receives a sign-in link; a new address receives the usual signup verification.
- When a sign-in link is confirmed for an existing account, keep the original app user ID, profile, role, and data. Do not create a duplicate, change the stored password, add a password to an existing social account, or use the submitted registration password for that account.

## 3. Proposed decisions

| Question | Proposed decision |
| --- | --- |
| Which existing accounts qualify? | Active ordinary Web accounts with a verified mailbox, including Google-created accounts as well as GitHub and email/password. Keep privileged, legacy-only, pending-deletion, disabled, and unverified accounts on their existing supported paths. |
| When does a session start? | A separate first-party confirmation POST redeems a purpose-bound token. Opening the link alone does nothing. Reuse CR-0041's same-browser continuation rule; a different browser must start its own sign-in request. |
| Can a requester tell whether an email exists? | No. Use a neutral response and the same verification screen. Rate-limit requests and confirmation attempts, and do not expose account status or delivery errors publicly. |
| What is out of scope? | No changes to Google/GitHub verification, legacy endpoints, Android, the extension, or production flags. Leave existing password reset and credential management intact. |

## 4. Impact and acceptance

- Update Web auth requirements and acceptance in `docs/features/auth.md`, lifecycle/recovery and permissions rules where they govern sign-in, and the auth architecture and security documentation. Record the new mailbox sign-in credential and session revocation behavior in an ADR before implementation. Do not reuse email verification, provider linking, or reset tokens for sign-in.
- M1-04 follow-up. Add an opt-in, default-off Web flow and additive generated API contracts if required. Keep current callers and flag-off behavior unchanged. Update the roadmap or project state, changelog, and local runbook after approval.
- Test both entry pages in Chromium and Firefox: new email signup, existing GitHub/email/password/Google accounts, invalid and replayed links, cross-browser fallback, neutral responses, unchanged passwords, same account ID, and default-off behavior.

## 5. Application Log

Approved on 2026-12-07, including eligible existing Google accounts. Implementation and local qualification are in progress.
