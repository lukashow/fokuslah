# ADR 0037: Email-only Web sign-in

**Status:** Accepted · 2026-12-07 · [CR-0042](../change-requests/CR-0042-email-first-web-sign-in.md)

## Decision

- Web-only, default-off email sign-in is separate from verification, recovery, and method-linking. The server generates a purpose-bound one-time token and stores only a digest bound to an HTTP-only initiating-browser cookie. The token is carried in the URL fragment and explicitly redeemed by a first-party POST, never by opening the link.
- Issue only to an ordinary active, verified account with an existing approved upstream identity. A GitHub-, Google-, or password-created account is equally eligible. Requests return the same response regardless of account existence, eligibility, cooldown, or delivery.
- Use a bounded Redis TTL, atomic consumption, an IP budget, and a per-mailbox cooldown. Recheck the original user, email, upstream UID, approval state and revocation before creating a session. The session does not claim proof of any social provider or password. Retain upstream revocation tracking at refresh.
- A different browser does not acquire a session. Do not replace an active browser session. New email/password registrations still use their existing signup verification. An already-used registration address requests sign-in instead and never updates credentials.

## Consequences

Mailbox possession becomes a credential for eligible Web accounts. Flags remain off by default; keep privileged, legacy-only, companion, and installed clients on their existing paths. Registration must not expose account existence through its visible verification outcome. Test scanner safety, replay, expiry, origin and browser mismatch, revocation, and unchanged original credentials before rollout.
