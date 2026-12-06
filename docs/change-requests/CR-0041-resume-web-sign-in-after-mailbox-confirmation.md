# CR-0041: Resume Web sign-in after mailbox confirmation

| Field | Value |
| --- | --- |
| Status | APPROVED |
| Requested by | Requester |
| Date | 2026-12-07 |
| Phase | P1 (M1-04) |
| Type | CHANGE_BEHAVIOR |
| Breaking for implemented code | No; add a separate Web sign-in continuation, leave confirmation-only callers unchanged |

## 1. Request (verbatim)

> finish the auto sign-in after email confirmation for GitHub, Google, and email/password, then test all 3 in Chromium and Firefox on localhost and confirm they open the same account. dont push or deploy

## 2. Interpretation

- Start from the ordinary Google, GitHub, or email/password control on the Web sign-in page. Do not require Settings, a separate Connect action, or the original provider.
- Keep [CR-0040](./CR-0040-google-account-password-setup.md)'s independent proof of the selected social identity and explicit one-time mailbox confirmation. A matching address, opening an email link, or merely requesting one grants no session.
- After confirmation and durable attachment, resume sign-in without a separate sign-in action **in the same browser that initiated the attempt and confirmed it**, provided no other account is signed in. Preserve the original account ID, approved methods, role, profile, and data.
- If another browser opens the link, show a neutral confirmation-only outcome and ask that browser to sign in normally. Do not deliver a session back to the initiating browser when it did not confirm the email.
- Keep flags off by default. No production, Android, extension, or legacy auth changes.

## 3. Decisions

| # | Question | Proposed decision |
| --- | --- | --- |
| 1 | What changes from CR-0040? | Replace “Return to Sign in” only for the same-browser, explicitly confirmed flow. Keep confirmation and session issuance separate. |
| 2 | How is continuation authorized? | A short-lived, single-use server record binds the attempt, browser, approved method and exact subject, existing account ID, and Firebase UID. The continuation is issued only after the existing confirmation transaction succeeds, and redeemed only by a first-party Web POST. |
| 3 | What if proof is stale, the account changes, or another session exists? | Do not start or replace a session. Recheck the owner, exact provider approval, upstream revocation, and eligible account state at redemption. Allow ordinary sign-in after linking if automatic continuation fails. |
| 4 | How do passwords differ? | Never save or carry forward the password used to request a link. After attachment, prefer normal credential exchange using the password just entered on the confirmation page. Do not extend emulator-only attachment to hosted projects as part of this change. |

## 4. Impact Analysis

### 4.1 Documentation edits (after approval)

| # | File and section | Planned edit |
| --- | --- | --- |
| 1 | `docs/features/auth.md`, FR-AUTH-18 and AC-AUTH-15 | Document same-browser continuation, different-browser fallback, and the Web-only additive contract. |
| 2 | `docs/architecture/auth.md` and ADR 0036 or approved successor | Define proof binding, single-use redemption, Firebase-origin refresh and revocation checks, and session isolation. |
| 3 | `docs/change-requests/CR-0040-google-account-password-setup.md` | Record the limited supersession of the return-to-sign-in behavior. |
| 4 | `docs/PROJECT_STATE.md`, `docs/CHANGELOG.md` and local deployment runbook | Record implementation and verified local behavior, without qualifying live providers. |

### 4.2 Code and roadmap impact

- M1-04 follow-up. Add an independently guarded Web continuation if architecture approval confirms the design. Keep existing contracts and flags unchanged by default. No new dependency proposed.
- In **Chromium and Firefox**, start with the same existing account; link each missing method from its ordinary sign-in control in the local stack. Use the original app account ID as the assertion after each confirmation resumes sign-in. Verify all three methods stay connected. Separately test replay, requester-only and cross-browser attempts, stale attempts, provider mismatch/revocation, and an already-signed-in different account.
- Never hand out a link-based session to an email scanner, expose a credential in a URL or log, or replace a different active Web session.

## 5. Application Log

Approved by the requester on 2026-12-07. Implementation and browser qualification are in progress.
