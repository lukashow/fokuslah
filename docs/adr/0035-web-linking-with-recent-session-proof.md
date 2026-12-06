# ADR 0035: Web linking with recent session proof

**Status:** Proposed · 2026-12-06

## Context

[CR-0036](../change-requests/CR-0036-reuse-recent-web-sign-in-proof.md) approves reusing recent original proof regardless of Web sign-in method. ADR 0034 still requires independent target proof, verified matching email, and one stable upstream UID. Its legacy-only fast path does not address an existing Firebase UID. The Web broker signs out of the Firebase SDK after the app session is issued, so a recent app session does not give a new auth popup an upstream Firebase user on which to perform client-side linking.

## Proposed decision

- Keep the active owner Web session and recent server-attested original authentication as the first proof. Retain validity and revocation checks for the original credential or provider. Bind the short-lived, one-use linking attempt to the initiating session and target.
- For an existing upstream UID, use a target-authorization flow that independently verifies the target provider subject and verified email **before** any attachment. Prefer an isolated callback and a server-authorized attachment to the owner’s existing UID after checking ownership and conflicts. Use the same approval and identity policy for a newly added password without replacing an existing credential. The current verified legacy redirect remains the baseline for accounts with no upstream UID.
- Investigate the Firebase Admin SDK attachment capability and the provider requirements in a disposable proof of concept before promising production compatibility. No browser-visible custom tokens, no longer-lived Firebase browser session, no email-based auto-link, no account merge, and no live rollout. Stale or missing owner proof takes the existing re-authentication route.

## Consequences

This avoids retaining upstream Firebase credentials on ordinary app pages. It adds a privileged server-side linking path and may require dedicated Google/GitHub OAuth callback configuration. The spike must establish that verified target proof is available without an upstream auto-link or duplicate account, and that retries, partial failures and conflicting identities preserve existing access. If these gates fail, keep the existing linking path until a revised design is approved.

## Alternatives considered

- **Retain the Firebase browser session:** simpler client linking, but changes existing sign-out and exposes longer-lived upstream credentials to the Web origin. Not selected.
- **Mint a Firebase custom token for linking:** quick restoration, but introduces a browser-visible sign-in credential rather than proof limited to one link attempt. Not selected.
- **Keep existing re-authentication for every Firebase account:** no architecture change, but does not satisfy direct linking for freshly signed-in owners.

## Local feasibility check (2026-12-06)

In the pinned Auth Emulator, the Admin SDK attached a fictional GitHub provider subject to a verified fictional owner and a separate user read returned that provider under the unchanged owner UID. This establishes attachment mechanics only. The provider evidence was synthetic; the check did not exercise OAuth callbacks, independent proof of the GitHub subject or primary email, collision handling, browser sign-in, or production compatibility. These still gate implementation and rollout.
