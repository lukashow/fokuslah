# ADR 0034: Enforce Web sign-in method links at the Fokuslah! broker

**Status:** Accepted · 2026-12-06

## Context

[CR-0033](../change-requests/CR-0033-link-web-sign-in-methods.md) approves one Fokuslah! account with explicitly linked Google, GitHub or email/password sign-in, including legacy admins. This decision amends [ADR 0032](./0032-firebase-web-auth-broker.md) only for explicit owner-authorized linkage.

The current identity constraint requires exactly one of the local password hash and Firebase UID. A legacy account cannot retain its password and gain a UID under that rule. In addition, Firebase may attach providers in some sign-in scenarios independently of the app’s linking attempt. The fact that a provider appears on the upstream record must not alone increase the methods that can sign into Fokuslah!, especially for an administrator.

## Decision

- Use a generated, non-destructive migration. Permit either credential or both, never neither. Preserve the current user row, role, original password, email uniqueness and unique Firebase UID.
- Persist app-approved Web methods, including their stable provider identity where applicable, independently of an upstream provider update. Do not store provider access tokens or passwords in the binding. Require the stable UID and approved method in the broker for linked accounts, including when the mutation feature flag is off. Check the expected identity before Firebase-origin refresh as applicable; legacy password-origin sessions remain legacy sessions.
- Begin linking only after recent proof of the original method and active, owner-scoped Web session verification. Use a short-lived one-use attempt bound to the owner, active session, and target method. At completion, verify the new credential’s signed identity and verified matching email, and re-check local ownership, expiry, session revocation and account status as part of the write. An externally attached method remains ineligible until this succeeds.
- Keep one stable upstream UID per account. A first legacy attachment and its first authorized method commit atomically. Reject an identity already owned by another account. Preserve working methods if Firebase succeeds but local completion fails: a new explicitly authorized attempt may finish the same attachment after fresh proofs. Do not delete, relink, or merge other accounts as a cleanup mechanism.
- Avoid a blind backfill of prior accounts’ upstream methods. Define and test compatibility with methods that worked before rollout (including already-multiple-provider accounts) before enforcing enrollment for existing Firebase accounts. Existing UID sign-in rules are not a reason to grant a new method during a linking attempt. Any provider or migration ambiguity blocks live enablement.
- Scope provider calls to isolated auth documents using the existing SDK and pinned project. Default new link mutations off; closing the flag leaves committed approved methods usable. Do not enable production as part of this change.

CR-0035 retains these checks. A successful legacy password login can serve as recent original proof only in its own live owner-scoped Web session, while the recorded password version still matches. The target credential and current account/session still require independent verification.

## Consequences

The app can keep old admin passwords working while admitting a verified additional method without a new local account. An app-authorized provider record adds a small schema and lifecycle surface, including concurrency, purge and rollout tests. It lets the app reject an upstream-only or partially completed link without disabling the original sign-in. Exact endpoint shapes and provider return handling belong in the auth spec after approval.

CR-0034 places the first-party entry point in Settings → Account. The isolated Web auth document remains the only place that loads provider code.

## Release gates

- A previously unmanaged account with a single proven existing Firebase method can enroll that method as its baseline. If the upstream record already lists multiple methods, preserve existing sign-in and withhold new linking until a trusted baseline is established.
- A successful emulator run does not qualify real providers. Verify real GitHub primary-email and provider-subject proof, Google and password linking, Chrome and Firefox, compatibility for existing multi-method records, and the targeted database upgrade before enabling the production flags.

## Alternatives considered

- **Use only Firebase's linked-provider list:** smaller schema, but an upstream attachment can appear before the app finishes checking the owner, the new identity, and the live session.
- **Replace the legacy password when attaching a UID:** loses the original sign-in and can break existing Web, extension, Android and admin recovery paths.
- **Map additional Firebase UIDs to one local account:** allows a wider identity model but expands refresh, deletion and migration complexity beyond the approved single-UID architecture.
