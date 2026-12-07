# CR-0046: Replace Web email/password and email-link sign-in with email + sign-in token

| Field | Value |
| --- | --- |
| Status | APPLIED |
| Requested by | Project owner |
| Date | 2026-12-07 |
| Phase | P1 (M1-04, M7) |
| Type | CHANGE_BEHAVIOR · REMOVAL |
| Breaking for implemented code | Yes for retiring Web credentials and Web auth email actions |

## 1. Request (verbatim)

> the idea now is cancel all the email password stuff, change it to email-token just like the extension
>
> 1. email now cannot register , delete all related stuff while keeping the visual clean
> 2. email can sign in only with the token generated, the token now valid all the time unless user regenerate (cancel the 5 minute refresh)
> 3. this mean that email sign in wouldnt send email now, or redirect to other stuff.
> 4. delte all the related commit that violate this idea.

Requester correction:

> no, keep only one token, only change when user change.

## 2. Interpretation

- Web Register offers Google and GitHub only; remove email/password fields, toggles and related copy.
- Web Login retains Google and GitHub and offers Email + Sign-in token. Submitting those fields signs in inline to the existing account and takes the user to their normal app destination on success. It does not send email, create an account, open an OAuth popup, or navigate to a confirmation page.
- Each account has at most one sign-in token, shared by Web and Extension. An active account owner generates it in Settings after fresh proof. It is reusable and has no expiry; only an explicit owner regeneration replaces it and invalidates the old value. Signing in or opening Settings never changes it. Show the full value only on generation or regeneration. Ineligible accounts cannot use it.
- Remove Web password setup and recovery entry points and the obsolete Web email-link sign-in flow. Keep unrelated email, social identity checks, Google/GitHub linking and account data intact. Never link identities on email match alone.
- Supersede the conflicting portions of CR-0040 through CR-0044. Leave existing Git and migration history intact; revert only isolated, fully superseded changes and use targeted removal where commits mix kept and retired behavior. Preserve the teammate's Extension compatibility work. Review CR-0045 by mail purpose, not by blindly reverting the transport.

## 3. Decisions

| # | Question | Proposed decision | Decided by |
| --- | --- | --- | --- |
| 1 | Web token versus Extension code | One reusable token shared by Web and Extension, with no expiry, automatic refresh or consumption. Replace the old short-code format with a high-entropy value (at least 128 bits of randomness); verify the published Extension accepts the new value before rollout. Do not promote an issued short code into a permanent credential. | Shared token and manual rotation requested; format proposed |
| 2 | Access for password-only users and operators | Keep existing account data. Require an approved recovery or transition path before disabling the only working credential of any affected account, including operators. Do not assume an email match proves ownership. | Approved: preserve legacy access temporarily |
| 3 | Session handling on regeneration | Atomically invalidate the old credential for future sign-ins across both clients. Existing sessions keep their normal lifetimes and remain separately manageable. Session refresh does not change the sign-in token. | Approved |

## 4. Impact Analysis

### 4.1 Documentation edits (in apply order)

| # | File & section | Edit | New/changed IDs |
| --- | --- | --- | --- |
| 1 | `docs/product/scope.md`, `docs/business/glossary.md` | Define the Web token as an existing-account credential, not registration or an app session. | — |
| 2 | `docs/business/feature-rules.md`, `docs/business/user-lifecycle.md`, `docs/business/permissions.md` | Define issuance, eligible states, owner scoping, rotation, revocation and legacy access cutover. | Allocate next free rule IDs on integration baseline |
| 3 | `docs/features/auth.md`, `docs/features/users.md` | Retire the Web email/password and emailed sign-in actions; replace the Extension-only short-code rules with shared issuance, redemption and rotation. | Amend FR-AUTH-17, FR-AUTH-18 and AC-AUTH-14; allocate next free IDs as needed |
| 4 | `docs/architecture/auth.md`, `docs/standards/security.md`, auth ADRs | Require a new auth ADR; define credential hashing, secure handling and guessing defenses; supersede only conflicting decisions. | Reserve ADR on integration baseline |
| 5 | `docs/architecture/api.md`, `docs/architecture/database.md`, `docs/architecture/deployment.md` | Document the additive contract, deployment gates and storage/rollback plan if adopted. | — |
| 6 | `docs/ROADMAP.md`, `docs/PROJECT_STATE.md`, `docs/CHANGELOG.md`, CR index | Track implementation, tests, rollout gates, and partial supersession. | M1-04 / M7 follow-up |

### 4.2 Code & roadmap impact

| Area | Impact |
| --- | --- |
| Implemented work | M1-04 Web auth, M7 Extension sign-in, Account Settings token UI and legacy account access. Verify Store build compatibility; leave Android handoff unchanged. |
| Done when | Google/GitHub can register and sign in; the same email + token signs in to the same account on Web and Extension repeatedly, including after five minutes, with no email or confirmation route. After one owner regeneration both clients accept only the new token. Ineligible accounts are refused without mutating their token. Localized UI exposes no retired actions. |
| API/DB | Keep the shared credential distinct from passwords and session tokens. Persist one current hash per owner, owner-scope issuance, rate-limit redemption, reject with generic errors and preserve ordinary session issuance. Additive migration first; no account deletion or rewrites of applied migrations. Audit all consumers before retiring the legacy Web actions or changing the Extension response contract. |
| Dependencies / ADR | No new dependency proposed. Auth ADR and rollout approval required. |

### 4.3 Risks & open points

- Anyone holding the current token and its email can reuse it. Never put it in a URL, logs, or app-managed browser persistent storage. If exposed, regenerate it and review active sessions.
- Verify local Chromium and Firefox with both social providers, shared token login and rotation, account eligibility, and no email delivery. Test the actual Store build for token length, input handling and sign-in response compatibility; verify Android handoff is unchanged.
- Decide how existing password-only users and administrators obtain an approved replacement credential. No production cutover until this is resolved.

## 5. Application Log

Implementation in progress in an isolated local worktree. No production rollout or history rewrite.
