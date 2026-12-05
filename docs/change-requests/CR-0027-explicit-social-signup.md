# CR-0027: Explicit social signup before provider redirect

| Field | Value |
| --- | --- |
| Status | APPLIED |
| Requested by | User (chat) |
| Date | 2026-12-05 |
| Phase | P1 (M1-04) |

## Decision

On Web login and registration, existing Google and GitHub users may sign in without accepting Terms again. On the registration page only, new social users may check the current Terms and explicitly choose “Create account with Google/GitHub” before leaving the site. On return, first attempt LOGIN. Only a verified identity for which the broker reports signup is needed may proceed automatically, using the provider display name or a sanitized email prefix. For a new social user returning to login, or if the name is unusable or matching consent is absent, show the existing editable name and unchecked Terms confirmation.

Store only the chosen provider, current Terms version and a five-minute expiry in tab-scoped session storage. Consume the record once on return. Never store provider tokens or user details in this record. Keep the existing in-memory GitHub proof retry behavior and verification fallback. No API, session, policy, flag or legacy-account changes.

## Impact

- FR-AUTH-15 and AC-AUTH-12: define the explicit pre-redirect submission and retain the post-redirect fallback. [CR-0029](./CR-0029-first-party-email-actions.md) adds a return status without changing those consent rules.
- ADR 0032 and CR-0025/0026: this is an additional explicit submission path; verified-identity, GitHub proof and Terms requirements are unchanged.
- Web: shared auth layout, localized copy and offline icons. The legal privacy disclosure remains unchanged.

Approved in chat on 2026-12-05.
