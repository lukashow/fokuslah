# CR-0043: Production password setup and mailbox-confirmed Web linking

| Field | Value |
| --- | --- |
| Status | APPROVED |
| Requested by | Stuck Queue Valley |
| Date | 2026-12-07 |
| Phase | P1 (M1-04) |
| Type | CHANGE_BEHAVIOR |
| Breaking for implemented code | No planned breaking change; additive Web behavior behind default-off rollout |

## 1. Request (verbatim)

> go ahead, draft the CR-0040 follow-up so Google, GitHub and email/password can link to the same account from /login or /register after email confirmation. keep email-only login as default, dont implement or deploy yet

## 2. Interpretation

- This follows [CR-0040](./CR-0040-google-account-password-setup.md). Keep its Google and GitHub mailbox-confirmed linking flow and qualify it alongside the new hosted first-password flow. An already connected method signs in normally; it does not start another linking challenge.
- Keep [CR-0042](./CR-0042-email-first-web-sign-in.md)'s email-only default on localized Login. Propose secondary **Set up a password** and **Use a password** actions: the former starts mailbox-confirmed first-time setup and the latter signs in using an already linked password. Neither makes the password field part of the default Login form.
- On localized Register, a new email can register with email and password under the existing verification and Terms rules. For a missing password method on an eligible existing account, route to the same neutral inbox screen and never save, retain, or send the password entered on Register as part of the linking attempt. Only the confirmed first-party action page may accept the new password. Keep normal signup available for new Google or GitHub users.
- From either page, an unlinked Google or GitHub method requires fresh proof of the selected provider identity, a verified email matching the existing account's verified mailbox, and explicit confirmation through that mailbox. Do not require signing in with a different provider. A matching email by itself does not grant access.
- All three methods must resolve to the same existing Fokuslah! user ID and Firebase UID, without re-running onboarding or changing roles, data, or existing credentials. Settings shows **Connected** only after server-approved linkage. Retain [CR-0041](./CR-0041-resume-web-sign-in-after-mailbox-confirmation.md)'s guarded same-browser continuation where enabled; merely opening a link performs no linking and does not create a session.

## 3. Decisions

| # | Question | Decision | Basis |
| --- | --- | --- | --- |
| 1 | What stays the default? | Email-only Login; password actions are secondary. | User request for default; secondary labels are proposed |
| 2 | Who is eligible for public linking? | Active, verified regular Web accounts with a current upstream identity and trusted local enrollment. Admin, legacy-only, unverified, disabled, and pending-deletion accounts keep their existing paths. | Preserve CR-0040 eligibility |
| 3 | What happens if a password or another owner already exists? | Never overwrite a password; preserve the neutral public response and offer existing recovery. Never transfer a provider from another account. No duplicate accounts or email-based UID reassignment. | Proposed release invariant |
| 4 | What constitutes proof? | Short-lived, single-use, purpose- and owner-bound mailbox confirmation plus fresh, independently verified identity for a social link. Explicit completion only. Recheck owner, email, identity and eligibility at completion. | Preserve CR-0040 and ADR 0036 |
| 5 | When can it ship? | Hosted password setup stays default off, independently controllable from existing social linking. Qualify on a dedicated non-production hosted Auth project before a separate rollout decision. | Proposed; drafting does not authorize rollout |

## 4. Impact Analysis

### 4.1 Documentation edits (after approval, in apply order)

| # | File & section | Proposed edit | IDs |
| --- | --- | --- | --- |
| 1 | `docs/business/feature-rules.md`, `docs/business/user-lifecycle.md`, `docs/business/permissions.md` | State first-password-only behavior, neutral responses, and unchanged eligibility/owner boundaries. No new limits proposed. | Extend existing auth rules; retain existing IDs |
| 2 | `docs/features/auth.md`, `docs/features/users.md` | Update Login/Register and confirmation requirements, reconcile the existing demo-only description, and verify all three approved methods in Account Settings. | Extend FR-AUTH-18 and AC-AUTH-15; retain existing IDs |
| 3 | `docs/adr/0036-mailbox-confirmed-web-linking.md` or a follow-up ADR | Record the approved hosted operation, proof-to-credential boundary, no-overwrite guarantee, and partial-success recovery. | ADR 0036 follow-up if a new decision is needed |
| 4 | `docs/architecture/auth.md`, `docs/architecture/deployment.md`, `docs/standards/security.md` | Document hosted/App/API flags, proved provider and email settings, qualification, rollback, and PRV-09 verification. No new client-origin exception proposed. | PRV-09 unchanged |
| 5 | `docs/ROADMAP.md`, `docs/PROJECT_STATE.md`, `docs/CHANGELOG.md` | Add the M1-04 acceptance gate and record actual verification and rollout state once implemented. | M1-04 |

No change to product scope, glossary, domain model, notification catalog, realtime, device pairing, or dependency inventory is expected if the existing challenge record and templates suffice. Reassess those entries if the approved design changes them.

### 4.2 Code & roadmap impact

| Area | Impact |
| --- | --- |
| M1-04 | Done when Chromium and Firefox prove both entry pages can add a missing method with mailbox confirmation on a dedicated hosted test project, and all three linked methods subsequently resolve to the same app account. |
| Data and contracts | No destructive migration or breaking API change planned. Reuse existing mailbox purposes and contracts where suitable; any additive contract change follows the schema, generator, and drift-check workflow. |
| Client scope | Web only; preserve locale parity and localized theme. No Android, extension, legacy login, or signed-in Settings linking changes. |
| Rollout | Separate default-off control for hosted first-password setup. No production flag, configuration, deployment, or data change in this draft. |

### 4.3 Risks & open points

- **Blocking feasibility gate:** The present hosted guard rejects password setup. Approve only a supported production credential-linking operation that demonstrably refuses to replace an existing password, including races with Settings and upstream changes. A pre-check followed by an unrestricted admin password write is insufficient. Keep enumeration protection enabled; see [the provider's linking requirements](https://docs.cloud.google.com/identity-platform/docs/admin/email-enumeration-protection). If the guarantee cannot be established in a hosted test project, keep hosted setup off and return for an architecture decision.
- Verify that a provider-side success followed by a local failure leaves the unapproved method unusable in Fokuslah! until secure reconciliation. Retries must not replace credentials, reassign an identity, mint a session from partial state, or erase an existing approved method. Preserve normal revocation checks.
- Verify invalid, expired, replayed, mismatched, cancelled, and concurrent attempts; two-browser behavior; ineligible and unknown addresses; existing or upstream-only passwords; flag-off mode; and successful sign-in from a fresh session using each method. Never log passwords, tokens, confirmation URLs, or mailbox contents.

## 5. Application Log

Approved by the requester on 2026-12-07. Implementation and rollout are pending.

2026-12-07: [ADR 0038](../adr/0038-hosted-first-password-only.md) accepted. Login stays email-only by default. **Use a password** signs in with an existing password; **Set up a password** collects a first password only after mailbox confirmation. Hosted password setup remains gated on a supported atomic first-write-only operation. No implementation or deployment was approved alongside this architecture decision.

Hosted qualification, 2026-12-07: the authenticated Identity Platform linking candidate failed the no-overwrite gate in the dedicated hosted QA project. The operation returned HTTP 200 for a user who already had a password, and the original password no longer signed in. Two concurrent first-password operations on a separate fixture both returned HTTP 200, but only one submitted credential worked afterward. All disposable users created by the probes were removed. This is provider-level evidence, not browser acceptance evidence. Keep the hosted guard and email-only Login unchanged. A follow-up architecture decision is required before implementation: select a hosted operation with an enforceable first-write-only invariant, or propose a separately approved credential model.

Live Chrome verification confirmed email-only by default and reversible selection of Use a password. [SPIKE-0004](../spikes/SPIKE-0004-hosted-first-password.md) records the remaining authority decision. Hosted password attachment and three-method sign-in on the same account remain unverified.
