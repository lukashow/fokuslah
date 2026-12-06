# ADR 0036: Mailbox-confirmed Web sign-in method linking

**Status:** Accepted · 2026-12-07

## Context

[CR-0040](../change-requests/CR-0040-google-account-password-setup.md) was approved on 2026-12-07. It lets ordinary eligible account owners add a sign-in method from Web Login or Register without using a previously connected provider. [ADR 0034](./0034-owner-approved-web-sign-in-methods.md) currently requires an active owner session and recent original proof. This proposal would amend that rule only for the new public Web entry points. Settings linkage keeps its existing owner-session checks.

## Decision

- Keep normal signup and sign-in independent for Google, GitHub and email/password. Add purpose-specific server endpoints for starting and confirming this flow; do not change existing endpoint behavior. Place mutations behind a new default-off flag and keep committed methods usable when it is off.
- Send a short-lived one-use email challenge only to the existing verified mailbox of an eligible account. Store only its hash and server-owned attempt metadata. Bind it to the existing user, Firebase UID, verified address, requested method, and, for social methods, the verified target subject. Never require a different provider. Use uniform public request responses, first-party localized action pages, rate limits and explicit final submission. A mail scanner following the link must not consume it or change credentials.
- For password setup, accept the password only after valid mailbox proof; never overwrite an existing upstream or legacy password. Do not log, mail, or store a pending plaintext password. Apply the same password policy as Web signup.
- For social linking, require independent proof from the selected provider. Prefer an isolated server OAuth callback with validated state, exact callback binding and provider verification before attachment; keep provider credentials out of the browser and do not retain them in the attempt. Verify Google's signed provider subject and verified email; for GitHub, verify the authenticated subject and verified primary email using the existing server-side proof policy. Prove the required provider configuration and same-UID attachment in disposable tests before committing to it. Do not fall back to client-asserted email, a browser-visible custom token, or a second upstream account.
- Recheck eligibility, association, revocation and uniqueness at completion. Exclude privileged, disabled, pending-deletion and legacy-only accounts from this public linking path. Serialize by owner and use a durable retry state so upstream attachment without a local commit never authorizes the new method. Reconcile only with fresh proofs of the exact original owner and target. Do not unlink someone else's provider or roll back a potentially committed change on an ambiguous response.
- Keep the existing local allowlist as the source of truth for sign-in and Settings status. Notify the verified mailbox on successful attachment. No session goes to the browser that merely requested an email.

## Consequences and verification gates

Mailbox ownership is enough for this narrowly scoped method addition; inbox compromise therefore carries more risk than the existing re-authentication flow. Rate limits, eligibility rules and notification reduce but do not remove that trade-off. Implementation needs mail delivery, an additive generated contract and a durable, non-destructive attempt store. Web Chromium and Firefox emulator checks must demonstrate both entry points, stable user and provider IDs, status refresh, password setup, abuse and partial-failure rejection, legacy/companion compatibility and flags-off behavior. Simulated provider success does not qualify production OAuth callbacks.

## Alternatives considered

- Match email only: does not prove mailbox control or target-provider possession.
- Require the original provider: preserves the existing design but does not satisfy CR-0040.
- Reuse password-reset codes: mixes account recovery with adding a credential and blurs recipient, scope and replay protections.
