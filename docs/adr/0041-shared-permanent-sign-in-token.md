# ADR 0041: One shared permanent sign-in token

**Status:** Accepted · 2026-12-07 · [CR-0046](../change-requests/CR-0046-web-email-and-sign-in-token.md)

## Context

CR-0046 replaces the short Extension code and the emailed Web sign-in link. It supersedes the email-link and password-entry decisions in [ADR 0037](./0037-email-only-web-sign-in.md) and [ADR 0039](./0039-register-only-web-password.md) for the new Web sign-in and signup experience, without changing social ownership proof or existing app sessions.

## Decision

- Generate an opaque 32-byte random secret. Store only its SHA-256 hash and the upstream proof timestamp, if applicable, in owner-scoped Postgres storage. Do not convert old short codes into durable credentials.
- Use the same credential on Web and Extension through the existing sign-in exchange. No time expiry or consumption. Explicit owner regeneration atomically replaces the stored hash. First-generation requests never overwrite a configured token, and Settings reads configuration from the server. Suspension, deletion and upstream identity revocation still make the credential unusable.
- Issuance requires an active owner Web session and recent direct sign-in proof. An ordinary session created from the shared credential is not proof for rotation. Never return or log the old secret.
- Normal access/refresh sessions are unchanged. During the transition, existing password-only users and operators retain their existing sign-in path. Do not use a coincident email address as proof of account ownership.
- Web registration UI offers Google and GitHub only. Email + token submission itself sends no email. Standalone emailed sign-in is disabled; social identity linking confirmation is separate.

## Consequences

The same token can sign in repeatedly until the owner regenerates it. A captured token is reusable, so generation is explicit and the secret is shown only on issuance. Verify the published Extension accepts the longer credential before rollout.

## Alternatives considered

A short permanent code was rejected because its search space is too small for a long-lived credential. Separate Web and Extension secrets were rejected because the requirement is one shared credential.
