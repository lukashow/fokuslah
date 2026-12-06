# CR-0033: Link sign-in methods to one Fokuslah! account

| Field | Value |
| --- | --- |
| Status | APPLIED |
| Requested by | Requester |
| Date | 2026-12-06 |
| Approved by | Requester, 2026-12-06 |
| Phase | P1 · M1-04 follow-up |
| Type | CHANGE_BEHAVIOR |
| Breaking for implemented code | No; additive, default-off account-linking rollout |

## 1. Request (verbatim)

> yes include legacy accounts too, like the admin account. let users sign in with their original method first, then link Google, GitHub or email/password to the same account. draft the CR first, dont implement yet.
>
> If user sign in with email, then sign in with github, it automatically bind together, same as email.

## 2. Interpretation

- One Fokuslah! account can use Google, GitHub or email/password. Linking preserves the existing user ID, role, data, onboarding, Terms acceptance, and session rules. Include legacy local-password accounts and existing admins; an ADMIN role is never inferred from an email address or provider.
- **Email/password first, GitHub second:** Once the owner has signed in with their original password and starts **Connect GitHub**, complete linking automatically after successful verification. Do not ask for a second signup, display name, Terms acceptance, or a redundant confirmation after the provider returns. If the original sign-in is stale, ask for fresh proof before linking.
- **GitHub first from a signed-out browser:** When linking is needed, prompt the user to sign in with their original method. After successful original authentication, the same short-lived, user-initiated linking attempt may complete automatically if both identities still verify. If the attempt has expired or the browser changed, the user can start again from their account. Do not disclose which providers are already linked on a signed-out page.
- A normalized email match is necessary but is not authorization. The backend must require recent proof of the original account, proof of the new method, and verified matching email ownership. Require proof bound to an active, owner-scoped Web session and linking attempt. For GitHub, require a confirmed verified primary email and matching provider identity under CR-0026; otherwise do not link. The existing alternate sign-in methods remain available.
- Firebase Web accounts keep their existing Firebase UID and link additional methods to it. A legacy account may explicitly attach its first verified Firebase identity to the existing Fokuslah! user; keep the original legacy credential and its recovery flow working. Adding email/password to a social account configures its Firebase sign-in method, not a new Fokuslah! password. Do not copy or sync legacy passwords. Where a legacy password already exists, list it as the existing email/password method; no second password is needed to add Google or GitHub.
- Never merge two already-established accounts or reassign a method already owned by another account. Leave both unchanged on failure, including email mismatch, expired or replayed proof, cancelled OAuth, revoked sessions, concurrent claims, and deletion in progress. Keep account deletion and final provider purge scoped to the correct linked identity.

## 3. Decisions

| # | Question | Proposed decision | Source |
| --- | --- | --- | --- |
| 1 | Which accounts and methods? | All eligible Web accounts, including legacy and admins; Google, GitHub and email/password | Requested |
| 2 | What is automatic? | Completion after fresh original-account proof and the explicitly initiated new-method check; never from matching email alone | Requested, with proof boundary specified in this proposal |
| 3 | What happens when a method is already linked elsewhere? | No automatic merge, reassignment, credential copying or email-only recovery | Recommended |
| 4 | Where does provider linkage run? | Settings may show sign-in status and initiate a first-party handoff; external SDK/actions stay on an isolated localized auth document, never on ordinary Settings pages | Recommended |
| 5 | What ships first? | Add only; defer unlinking and account merging. Separate default-off linking control; disabling new links must not invalidate existing sign-in methods | Recommended |

## 4. Impact Analysis

### 4.1 Documentation edits (in apply order, only after approval)

| File and section | Proposed change |
| --- | --- |
| [Product scope](../product/scope.md), auth scope | Make explicit Web method linking in scope; leave Firebase-native Android and extension sign-in out. |
| [Glossary](../business/glossary.md), auth terms | Distinguish account linking, sign-in method and account merge. |
| [Domain model](../business/domain-model.md), User / AuthSession; [Feature rules](../business/feature-rules.md), auth boundaries | Document one local user and role, one unique linked Firebase UID, recent proof, attempt expiry, and no email-only linkage. |
| [Permissions](../business/permissions.md) and [User lifecycle](../business/user-lifecycle.md), auth / deletion | Owner-only linkage for eligible ACTIVE accounts, including admins, with no role or lifecycle transition; reconcile deletion and purge when a legacy account gains a Firebase UID. |
| [Auth](../features/auth.md), scope, broker, API, UI, acceptance; [Users](../features/users.md), settings and deletion | Narrow the current account-linking exclusion; preserve FR-AUTH-02 email uniqueness. Amend FR-AUTH-15 and AC-AUTH-12 on explicit linking versus prohibited email-only joining. Add dedicated linking requirement and acceptance coverage; update FR-USR-10 proof paths as needed. Localize the UI in en, ms and zh-CN. |
| [ADR 0032](../adr/0032-firebase-web-auth-broker.md), [ADR 0006](../adr/0006-auth-strategy.md), and new ADR amendment | Preserve app-issued sessions, UID-first sign-in and no password synchronization; define explicit legacy-to-Firebase binding, replay protection, and handling if a provider action succeeds but the local binding fails. |
| [Auth architecture](../architecture/auth.md), [Database](../architecture/database.md), [API](../architecture/api.md), [Deployment](../architecture/deployment.md), [Observability](../architecture/observability.md) and [Security PRV-09](../standards/security.md) | Document additive Web endpoints and proof transport, existing uniqueness constraint, fail-closed rollout, audit redaction, and the narrow auth-document boundary. Update public privacy disclosures if linked provider data handling changes. |
| [Roadmap](../ROADMAP.md), [Project State](../PROJECT_STATE.md) and [Changelog](../CHANGELOG.md) | Record the M1-04 follow-up and its separate rollout gate. Keep older CRs as historical decisions; reference the superseding requirement in current specs. |

### 4.2 Code and roadmap impact

| Area | Proposed impact |
| --- | --- |
| Existing behavior | Keep legacy password login/reset, Android and extension login, local JWTs, `auth_sessions`, Web refresh cookies, onboarding and existing deletion rules. Link writes require fresh re-authentication even for admins. |
| Web/API | Add authenticated linking initiation/completion and a first-party auth handoff. Validate fresh signed provider claims in the pinned project, match verified normalized email, update only the original owner atomically, and make retries idempotent. Keep one-time state short-lived, session-bound and cleared on cancellation or completion. Keep pending provider credentials out of URLs, logs, and persistent browser storage. |
| Data/contracts | Reuse nullable unique `users.firebase_uid` for the initial legacy attachment and upstream Firebase provider data for additional methods. No bulk backfill, duplicate account creation, destructive migration, or breaking API change proposed. Any new contracts are additive and generated from schemas. New dependencies are not proposed. |
| Acceptance | Local API tests and Chrome/Firefox acceptance for email→GitHub and Google↔GitHub, social→email/password, and legacy including an admin fixture. Assert identical user ID/role/data, standard sign-in after linking, and unchanged legacy auth. Test signed-out collision recovery, wrong email/unverified/GitHub proof, pre-existing ownership, races, session revocation, cancellation, expiry/replay, deletion, flag-off behavior, and no ordinary-page provider traffic. Qualify real providers outside production before rollout. |

### 4.3 Risks and open points

- The signed-out collision prompt must not reveal enrolled providers or account registration state. Store no credential material in logs; do not echo raw provider errors.
- This is not a Firebase Console auto-link toggle. An existing legacy account cannot be assigned a Firebase UID merely because its email matches. If a provider operation leaves conflicting ownership or partially completes, fail closed, leave the original sign-in working and define a safe retry in the ADR.
- An existing admin who cannot prove the original sign-in **and** the matching verified identity cannot link using this flow; use the existing recovery procedure. No admin-specific bypass is proposed.
- No rollout, account data changes, or application implementation before approval.

## 5. Application Log

| Commit | Summary |
| --- | --- |
| 04a92294 / e0813bd8 | Apply owner-approved linking behavior and acceptance criteria to the source specs. |
| 6c318172 / dd8a5a70 | Preserve legacy credentials and enforce proof, session binding, a one-use attempt and a stable provider identity. Live rollout remains separate. |
| 1a39a004 | Require explicit browser selection and verify the running engine. Chromium 159.0.8154.6 and Firefox 159.0 passed the local legacy-admin original-password and simulated GitHub smoke (same user ID and role). Live providers, the remaining acceptance matrix, and upgrade qualification are still open; both flags remain off. |
