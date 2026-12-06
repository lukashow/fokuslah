# CR-0040: Independent Web sign-in and signup with verified account linking

| Field | Value |
| --- | --- |
| Status | APPROVED |
| Requested by | Requester |
| Date | 2026-12-07 |
| Phase | P1 (M1-04) |
| Type | CHANGE_BEHAVIOR |
| Breaking for implemented code | No breaking change proposed |

## 1. Request (verbatim)

> can u make it so an existing Google user can set a password from the register page and auto link it after verifying the same email, without signing in with Google first? draft the CR first, dont implement yet

> draft together i want either google, github, email all can independently register and signup not only in the setting, but also in the /login or /register page without involving other login method. These login method will showing binding status together in the account setting

## 2. Proposed behavior

- Both localized Web **Sign in** and **Register** offer Google, GitHub, and email/password. Each may start the flow independently: an approved method signs in to its existing account, while a new verified identity can continue into normal signup. From Sign in, clearly label the transition to account creation before collecting Terms consent. From Register, an already-linked method signs in without creating a duplicate.
- If Google or GitHub is not linked but provides a verified email matching an eligible existing account, let the user confirm the connection from the current flow. Require possession of the selected provider identity and a one-time confirmation sent to the existing account's verified mailbox. Do not require a different sign-in method or a visit to Settings. Never move a provider identity already owned by another account.
- For email/password on either page, if no password is connected, offer **Set up a password** and use the email-confirmed flow below. An existing password must be entered to sign in, or recovered through the existing reset flow; Register never replaces it.
- **Settings → Account → Sign-in methods** lists Google, GitHub, and Email and password together. Show Connected only for a server-approved link; update after completion and refresh. Leave incomplete, conflicting, or unverifiable attempts unconnected. Settings remains an optional place to connect a method, not a prerequisite.

- On Web Register, offer a way to add a password that starts with an email address. Keep the public response neutral regardless of whether the address exists or is eligible.
- For an eligible active account with an already-verified address and no password sign-in method, send a short-lived, single-use setup link to the verified address on the existing account. No Google sign-in is required for this new flow.
- Opening the link takes the mailbox owner to a first-party password setup page. Only that page, after validating the link, may accept a new password. A password entered before mailbox proof is never saved, linked, or carried forward. This prevents a requester from choosing a password and having someone else accidentally activate it by clicking an email.
- After explicit submission, link email/password to the same account. Keep Google, other already-connected providers, the existing user ID, role and data. Do not create another account, repeat onboarding or accept Terms again. Return to Sign in; do not issue a session to the browser that requested the link.
- Do not overwrite an existing password; direct the user to the existing reset flow through neutral copy. This proposal covers ordinary active Web accounts with a verified mailbox; privileged/admin accounts and legacy-only migrations are excluded from the new public linking flow unless separately approved. Keep Settings linking and existing client contracts unchanged by default.

## 3. Decisions and security boundaries

Mailbox possession is the proof for this narrowly scoped flow. A matching email string or an existing provider's verified-email flag is not proof that the requester controls that mailbox. This changes the original-provider requirement for eligible public linking on Sign in and Register: confirm via the existing mailbox instead of asking for a different provider. It supersedes the original-method prompt in CR-0038 only for these cases; provider possession, ownership checks, explicit consent, and same-account invariants remain. The signed-in Settings flow otherwise stays unchanged.

Use a one-use token bound server-side to the existing user, provider identity, verified address, and exact setup/linking purpose. For social linking also bind the selected provider subject and attempt. Rate-limit requests and verification attempts, avoid email enumeration, and never log passwords, tokens or full action URLs. Recheck eligibility at completion; reject expired, replayed, mismatched, concurrent, disabled, and pending-deletion attempts without changing any approved method. Do not consume a setup request or attach credentials on link-open alone. Notify the verified mailbox after a successful addition. Keep default-off rollout and existing production settings unchanged pending approval.

## 4. Impact and acceptance

1. Review ownership/recovery rules in `docs/business/user-lifecycle.md` and `docs/business/permissions.md`, then update the Web requirements and acceptance in `docs/features/auth.md` (FR-AUTH-16 and AC-AUTH-13; add distinct requirement and acceptance IDs if warranted). Document the limited exception to original-method proof in CR-0033/0038; do not relax their other flows.
2. Review `docs/architecture/auth.md`, `docs/standards/security.md`, and ADR 0032 for the first-party handler, mail delivery, binding, partial failures, and rollout isolation. An approved architecture decision is required before implementation. Do not silently repurpose an existing password-reset token or change existing REST contracts. Any additive schema, API, migration, or generated contracts needed must be identified in that design.
3. Update the M1-04 delivery record, project state, changelog, and three Web locales as part of approved implementation. No Android or extension changes proposed.
4. Verify in Chromium and Firefox with the local Auth Emulator: start from both pages with each method; independently create new accounts; sign in to existing accounts; add a password or social method by mailbox confirmation without using another method; sign out and use each connected method to reach the same user ID; see all three connected statuses update correctly in Settings. Cover existing password, ineligible/unknown accounts with indistinguishable public responses, expired/replayed links, concurrent completions, changed email, partial failures, and flag-off behavior.

## 5. Approval

[CR-0041](./CR-0041-resume-web-sign-in-after-mailbox-confirmation.md) supersedes the return-to-sign-in behavior only when the initiating browser confirms the link and has no existing session.

Requirement and [ADR 0036](../adr/0036-mailbox-confirmed-web-linking.md) approved on 2026-12-07. Implementation and local qualification are pending; no rollout is approved.
