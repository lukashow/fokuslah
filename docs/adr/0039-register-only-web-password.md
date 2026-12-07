# ADR 0039: Keep email-first Web Login free of password entry

**Status:** Accepted · 2026-12-07 · [CR-0044](../change-requests/CR-0044-register-only-web-password.md)

## Context

[ADR 0037](./0037-email-only-web-sign-in.md) introduced email-only Web Login. [ADR 0038](./0038-hosted-first-password-only.md) later specified secondary Login password actions and a separate rollout setting for direct password sign-in. CR-0044 supersedes those specific UI and rollout decisions, not the first-password security requirements.

## Decision

- Email-first Web Login offers an email sign-in link plus Google and GitHub, without password sign-in or password setup controls. Remove the standalone Web build input for the optional Login password mode.
- Web Register keeps email and password for new registrations. Register is the only Login/Register entry point for first-password setup when supported. The Register draft password is not reused after mailbox confirmation.
- Dedicated password recovery, the flag-off password form and Settings linking stay unchanged. Hosted first-password attachment stays disabled until the credential authority can guarantee no overwrite under concurrent writes, as required by ADR 0038.

## Consequences

Users with an existing password use an email link or a linked social method on email-first Login. Deployment does not gain a new enabled flag, API or database change.

## Alternatives considered

Keep a secondary password switch. Rejected because it adds a choice to the email-first Login flow without changing what Register or password recovery can do.
