# CR-0032: Integrate redesigned onboarding with Firebase Web auth

| Field | Value |
| --- | --- |
| Status | APPLIED |
| Approved | Requester, 2026-12-06 |
| Phase | P1 (M1-03 and M1-04) |
| Type | CHANGE_BEHAVIOR |

## Approved scope

- Integrate the six-step Web onboarding and reset flow with the verified Firebase Web signup and first-party password recovery in CR-0031. Keep the existing CR-0030 display-name step ahead of the wizard only for accounts with `displayNameRequired: true`.
- Show and preserve the existing focus schedule until the user explicitly edits it. The schedule editor may replace availability on save; skipping or continuing without edits must not rewrite it.
- Make the fifth screen a privacy review rather than a new agreement. The existing `PAIRING` checkpoint advances progress only. Keep the Terms accepted at registration authoritative and existing monitoring consent flows unchanged.
- Retain all three locales, both sets of icons, generated contracts and the approved auth policy. Reset onboarding clears progression and selected focus context only; it does not change credentials, profile name, goals, consents, calendar availability or paired devices.

## Data and verification

The requester confirmed that neither candidate `0016` had been deployed to staging. Preserve auth `0016` unchanged and use Drizzle to generate `0017_onboarding_focus_context` and `0018_onboarding_step`, including ordered snapshots and journal entries. The integration does not rewrite the shared chain through `0015`. Verify the fresh chain and the upgrade from `0015` against fixture data; rerunning migrations must be a no-op.

Behavior and test authority: [user lifecycle](../business/user-lifecycle.md), [domain model](../business/domain-model.md), [users](../features/users.md) FR-USR-02/07/13 and AC-USR-05/10/11, and [auth](../features/auth.md) FR-AUTH-15 and AC-AUTH-12. [CR-0031](./CR-0031-firebase-web-name-and-terms-confirmation.md) continues to govern signup and password recovery.

This approval covers local integration and verification only. Keep existing production defaults and provider configuration unchanged. Do not push or deploy.
