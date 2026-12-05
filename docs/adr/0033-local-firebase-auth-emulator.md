# ADR 0033: Local Firebase Auth Emulator

**Status:** Accepted on 2026-12-05 with [CR-0028](../change-requests/CR-0028-local-firebase-auth-emulator.md).

## Context

[ADR 0032](./0032-firebase-web-auth-broker.md) pins the deployed Web broker to a cloud project. Local developers need to test the same Web and API flow without real Firebase credentials, providers or users. ADR 0032 remains authoritative for deployed authentication.

## Decision

Use the [Firebase Auth Emulator](https://firebase.google.com/docs/emulator-suite/connect_auth) with the `demo-fokuslah` project, loopback Auth on 9099 and Emulator UI on 4001. Run the CLI on demand without adding a package dependency. Enable the existing broker switches only in local config. Use local PostgreSQL and Redis, no service-account key, and no live GitHub email-proof requests.

Reject presence of the emulator host variable at API startup in production, regardless of flags. In development and test the server accepts only `localhost:<port>` and `127.0.0.1:<port>` and may use a project-only Admin app. Validate the process setting used by the Admin SDK; do not allow a remote or unvalidated target. Require the pinned project ID even in emulator mode.

Only a development Web build may connect to the emulator. A valid endpoint is a loopback HTTP origin with an explicit valid port. Wire only that origin into the necessary CSP directives for development auth pages. Do not add it to ordinary app pages, and do not use the cloud helper, cloud Auth APIs, or real provider sign-in as a fallback in the demo setup. For simulated social sign-in, permit the Firebase SDK redirect resolver's required Google-hosted bootstrap scripts on these development auth documents only. Allow the exact loader and module path in script CSP, not the entire host, and grant no additional cloud connection origins. Leave deployed flags, credentials, verification and CSP unchanged.

## Consequences

Developers test signup, verification, login, and simulated Google and GitHub without creating staging accounts. Provider acceptance and mail delivery still need separate verification. Emulated identities must never be trusted by a deployed instance. No changes to JWTs, sessions, API contracts, database schema or other clients.

## Alternatives considered

Shared staging: requires credentials and changes shared data. UI-only fixture: verifies layout but not the broker. A pinned CLI dependency: unnecessary for this opt-in local workflow.
