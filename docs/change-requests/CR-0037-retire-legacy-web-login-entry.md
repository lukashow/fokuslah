# CR-0037: Retire the separate legacy Web login entry

| Field | Value |
| --- | --- |
| Status | APPLIED |
| Requested by | Requester |
| Date | 2026-12-06 |
| Phase | P1 (M1-04) |
| Type | CHANGE_BEHAVIOR |
| Breaking for implemented code | Yes for access via the legacy Web form while the Web broker is enabled; no API or data removal proposed |

## 1. Request (verbatim)

> 1. wtf is this, didnt i say account can bind together? why this appear
> 2. delete, the old login page,  no need care about old user

## 2. Interpretation

- The screenshot is the current broker sign-in page, showing recovery actions for a same-email provider collision. The public sign-in screen does not authorize linking by email equality. Linking happens from an authenticated owner's Account settings, with separate proof of the target method. CR-0036 improves that signed-in flow and remains separate.
- When the Web broker is enabled, remove the separate “Use your original Fokuslah! password” action and stop offering the legacy Web form via `?legacy=1`. Keep one normal broker sign-in page and explain that the user should sign in with an already-connected method before linking another.
- Keep the fallback form when the Web broker flag is disabled, plus existing API endpoints, password hashes, accounts, and Android/Extension behavior. Do not remove recovery data, change provider trust, or enable any release flag.

## 3. Decisions

| Question | Proposed decision | Status |
| --- | --- | --- |
| Does removal apply when the broker is off? | No. Retain the flag-off Web fallback so the application remains usable with release flags off. | Requester approved |
| What happens to an admin or user with only a legacy password? | They cannot use the retired Web form while the broker is on. Before live activation, verify a supported sign-in for every operator/admin who still needs Web access. Do not delete any account or password. | Requester approved |

## 4. Impact analysis

| Area | Planned change |
| --- | --- |
| Product and business rules | Keep Web, Android, and Extension scope; document the Web-only entry retirement and the legacy password compatibility boundary. |
| Auth feature | Update FR-AUTH-15, FR-AUTH-16, AC-AUTH-12 and AC-AUTH-13 for broker-on navigation and collision guidance; keep UID, target proof, verified email, and owner-session requirements. |
| Architecture and security | Check localized route and recovery entry points, compatibility fallback, and administrative access; keep the broker, session format, and provider trust unchanged. |
| Code and verification | Remove broker-on legacy Web links and bypass navigation; verify all three locales, flag-off Web login, broker sign-in and collision messaging, and unchanged companion API login. No migrations or endpoint removal. |

## 5. Application log

Approved: retiring the broker-on Web form can remove Web access for legacy-only users and admins. Implemented the Web-only route and link change; this does not approve production rollout.
