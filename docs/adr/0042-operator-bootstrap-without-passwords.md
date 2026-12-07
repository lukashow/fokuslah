# ADR 0042: Bootstrap operators without passwords

**Status:** Proposed · 2026-12-07 · [CR-0047](../change-requests/CR-0047-retire-legacy-password-auth.md)

The requester deferred this operator work; it is not required for the Web login UI cleanup.

## Context

[ADR 0041](./0041-shared-permanent-sign-in-token.md) kept password-only account and operator access during a transition. CR-0047 approves ending that transition. The current operator seed depends on a local password; deleting that path first could leave operators without access. This decision supersedes only ADR 0041's legacy-password transition after approval. It does not replace the shared sign-in token.

## Decision

- Replace password-based operator bootstrapping with an explicit, server-side command for a trusted operator. It promotes an already signed-up, active account identified by both its Fokuslah! user ID and its attached identity UID. Require the exact existing identity to have a locally approved Google or GitHub subject and current upstream standing. Reject missing, ambiguous, stale, or mismatched records; use a transaction and write an administrative audit event. The command does not create an account, session, token, or password.
- Never grant admin based on an email match, a request from a browser, or an automatic deployment or migration. An operator must verify that the selected account can sign in before retiring the old path. No account data or password hashes are deleted in this change.
- Retain Google/GitHub Web sign-in, Android's browser handoff, and the shared token exchange on the existing Extension wire shape. The compatibility field named password carries the shared token on that exchange; it does not authorize legacy passwords after cutover.
- Verify non-production operator sign-in and access to an admin-only route, Android browser handoff, and the published Store package before retiring password entry points. Verify that regular users cannot elevate their own role, legacy password sign-in fails consistently, and password recovery or management cannot revive the old path after cutover.

## Consequences

This requires a working non-password sign-in method for operators. Existing account metadata, privileged roles, Android handoff, and token rotation are retained. The deployment operator must verify the replacement path before switching traffic. Production rollout remains a separate decision.

## Alternatives considered

An email-based admin allowlist was rejected because mailbox matching must not confer a privileged role. Keeping the password seed indefinitely was rejected because it would leave an active password path after retirement. An automatic data migration was rejected because it cannot prove the selected operator can sign in and creates privilege and lockout risks.
