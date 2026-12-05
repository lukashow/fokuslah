# CR-0026: Accept a verified GitHub primary email

| Field  | Value                                  |
| ------ | -------------------------------------- |
| Status | APPLIED (release candidate; flags off) |
| Date   | 2026-12-05                             |
| Phase  | P1 · M1-04                             |
| Type   | CHANGE_BEHAVIOR · TECH_DECISION        |

## 1. Request and approval

Allow users who sign in with GitHub to skip a redundant verification email when their verified primary GitHub email matches the address asserted by Firebase. Keep email verification when the match cannot be confirmed. The temporary staging pilot was approved on 2026-12-04; production rollout scope was approved on 2026-12-05. This release candidate does not enable flags, push, deploy, or migrate accounts. Keep Firebase's default hosted email action handler.

## 2. Decisions

- Verify the Firebase ID token in the pinned project, including revocation. Only a GitHub sign-in may use alternate proof. Require the same GitHub account ID as the signed Firebase identity and exactly one verified primary address matching the normalized Firebase email. Missing or invalid proof, an unavailable GitHub response, and mismatched data leave the existing verification flow intact. Do not change Firebase's verified flag, infer account links by email, or accept a GitHub access token by itself.
- Request only `user:email` for the additional GitHub proof. Hold that credential briefly in browser memory and send it to the same-origin broker. The API checks fixed GitHub endpoints under a bounded timeout with no redirects. Do not persist the token or email list; redact the token from logs. Keep the PRV-09 boundary on ordinary pages.
- If the broker returns `AUTH_FIREBASE_SIGNUP_REQUIRED` for a GitHub return that arrives on login with the proof feature enabled, keep the Firebase credential long enough to show the existing signup form. Current Terms and an explicit signup submission remain required; CR-0027 also permits submitting the signup intent before provider redirect. Other errors do not open the signup form.
- Apply the same proof rule to Firebase deletion reauthentication but keep the linked UID, recent sign-in, and session-bound single-use confirmation requirements. Preserve all legacy auth paths and existing verification for other providers.

## 3. Impact and evidence

| Order | Documents / surfaces                                                      | Change                                                                                                                            |
| ----- | ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| 1     | User lifecycle UL-01 / UL-04; FR-AUTH-15 / AC-AUTH-12; FR-USR-10          | Define acceptable GitHub proof, verification fallback, explicit signup recovery, and unchanged deletion ownership checks.         |
| 2     | ADR 0032, auth/deployment/observability architecture, PRV-09              | Record server-only GitHub proof, redaction, the default hosted email action handler (the separate [CR-0029](./CR-0029-first-party-email-actions.md) rollout can opt in to the first-party handler), and independently default-off API/Web flags. |
| 3     | Auth schemas, generated OpenAPI/SDK, API broker, Web auth pages and tests | Add the optional write-only proof field and the GitHub signup recovery. No database migration beyond CR-0025.                     |
| 4     | Roadmap, project state, changelog                                         | Record the release candidate and keep the production activation gate explicit.                                                    |

Manual temporary staging tests reported success for Google and GitHub signup, email/password signup and verification, password reset, and scheduling and cancelling deletion. The final upstream purge and production provider configuration were not qualified by those checks.
