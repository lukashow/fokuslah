# Feature: Authentication

| Phase | Domain keys | Depends on | Rules                                                                                                                                                                                          |
| ----- | ----------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1    | `auth`      | —          | [user-lifecycle.md](../business/user-lifecycle.md), [permissions.md](../business/permissions.md) §2, [ADR 0006](../adr/0006-auth-strategy.md), [architecture/auth.md](../architecture/auth.md) |

## 1. Purpose

Let users securely create an account with email and password, verify their email, sign in on web, extension and Android, keep sessions alive with rotating refresh tokens, and recover access.

## 2. Scope

**In:** register, email verification (link), resend verification, login, refresh, logout, logout-all, forgot/reset password, change password (in `users`), list/revoke auth sessions, admin seeding.
**Out:** direct client OAuth tokens as app sessions, account linking, Firebase-native Extension/Android login, 2FA, magic links, phone numbers, SSO. CR-0025 adds default-off Firebase Web identity exchange for email/password, Google and GitHub.

## 3. User Flows

1. **Register** → fill email, display name, password, accept Terms → account `PENDING_VERIFICATION`, signed in, redirected to `/verify-email/pending` → user clicks email link `/verify-email?token=…` → `ACTIVE` → redirected to onboarding.
2. **Login** → email + password → if `PENDING_VERIFICATION`: pending page; if onboarding incomplete: onboarding; else dashboard (or `?next=` path if it is a same-origin relative path).
3. **Forgot password** → enter email → always "If an account exists, we sent a link" → link `/reset-password?token=…` → new password → all auth sessions revoked → login page with success message.
4. **App load (web)** → `POST /auth/refresh` using the httpOnly cookie → access token kept in memory.

## 4. Functional Requirements

| ID         | Requirement                                                                                                                                                                                                                                                                                                                        |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FR-AUTH-01 | Registration requires `email` (valid, ≤ 254), `displayName` (2–50), `password` (8–72 chars, at least one letter and one digit), `acceptTerms = true`, `termsVersion` (must equal current `TERMS_VERSION` constant), optional `timezone` and `locale`.                                                                              |
| FR-AUTH-02 | Emails are normalized (trim + lowercase) before uniqueness checks and storage. Duplicate email → `409 AUTH_EMAIL_TAKEN`.                                                                                                                                                                                                           |
| FR-AUTH-03 | Passwords hashed with bcrypt cost 12. Passwords and hashes are never logged or returned.                                                                                                                                                                                                                                           |
| FR-AUTH-04 | Verification tokens: 32 random bytes (base64url), stored as SHA-256 hash, valid 24 h, single use. Using a consumed/expired token → `410 AUTH_TOKEN_INVALID`.                                                                                                                                                                       |
| FR-AUTH-05 | Resend verification: max 1 per 60 s and 5 per day per user; previous tokens are invalidated.                                                                                                                                                                                                                                       |
| FR-AUTH-06 | Login with wrong email or password returns the same `401 AUTH_INVALID_CREDENTIALS`. Login is allowed for `PENDING_VERIFICATION` and `PENDING_DELETION` users (gated afterwards per permissions §2).                                                                                                                                |
| FR-AUTH-07 | Token issuance per [architecture/auth.md](../architecture/auth.md): access JWT 15 min; refresh token opaque, 30-day sliding, rotated on every refresh; reuse of a rotated refresh token revokes the whole family (`401 AUTH_REFRESH_REUSED`).                                                                                      |
| FR-AUTH-08 | Web clients receive the refresh token only as an httpOnly cookie; extension and Android clients (header `X-Client-Type: EXTENSION                                                                                                                                                                                                  | ANDROID`) receive it in the response body. |
| FR-AUTH-09 | Forgot password always returns `202` regardless of account existence. Reset tokens: valid 30 min, single use. Successful reset revokes all auth sessions and sends `PASSWORD_CHANGED`.                                                                                                                                             |
| FR-AUTH-10 | Logout revokes the current auth session; logout-all revokes all of the user's auth sessions (including devices' sessions; devices remain registered but must log in again).                                                                                                                                                        |
| FR-AUTH-11 | Users can list their active auth sessions (client type, device label, last used, current flag) and revoke any one.                                                                                                                                                                                                                 |
| FR-AUTH-12 | Rate limits (per [standards/security.md](../standards/security.md)): login 5/min per IP+email and 20/min per IP; register 5/hour per IP; forgot-password 3/hour per email; refresh 30/min per auth session — 60/min while the presented token maps to a live session (CR-0021). Exceeding → `429 RATE_LIMITED` with `Retry-After`. |
| FR-AUTH-13 | Audit logs: `AUTH_REGISTERED`, `AUTH_EMAIL_VERIFIED`, `AUTH_LOGIN`, `AUTH_LOGIN_FAILED` (no password, email hashed), `AUTH_REFRESH_REUSED`, `AUTH_PASSWORD_RESET`, `AUTH_LOGOUT_ALL`.                                                                                                                                              |
| FR-AUTH-14 | An admin account is created/updated idempotently by `pnpm db:seed` from `ADMIN_EMAIL` and `ADMIN_PASSWORD` (status `ACTIVE`, verified, onboarding completed).                                                                                                                                                                      |
| FR-AUTH-15 | Firebase Web broker (CR-0025): verify issuer, signature, expiry and revocation in the pinned project, require verified email, and match by UID only. Explicit signup requires current Terms; CR-0030 moves the Firebase Web display name to first-time onboarding. On Web registration only, CR-0027 permits a checked Terms box plus an explicitly labeled social signup action before provider redirect; new social identities returning to login, or without valid consent, always require an explicit confirmation afterward. Login never creates an account, matching email never links, and no Fokuslah! password is created for Firebase users. Require a first-party Web refresh cookie; upstream credential revocation invalidates stale local sessions on refresh, including reuse grace. Legacy sign-in and recovery remain distinct. |

When CR-0026 is enabled, FR-AUTH-15 also accepts a server-confirmed, verified GitHub primary email that matches the email and GitHub account ID in the signed Firebase claims. Otherwise, keep the Firebase verification email for a reachable address; missing or GitHub no-reply addresses receive recovery guidance instead. A GitHub return on login that receives `AUTH_FIREBASE_SIGNUP_REQUIRED` may open the signup form but still requires explicit acceptance of current Terms. AC-AUTH-12 also covers both proof outcomes and the signup recovery.

CR-0029: show a localized status during provider redirect restoration and broker exchange. Collect current Terms on email registration before issuing verification. Under CR-0030, do not collect or persist a name in new pending signup state. The exact localized `/auth/action` document applies valid verification codes automatically and validates password reset codes before offering a new-password form. A verified, matching pending identity in this browser can use the existing broker within five minutes of email dispatch. A link opened elsewhere still verifies the email without signing that device in. After a successful exchange, stop polling and clear pending state immediately. A stale, canceled or mismatched flow must not auto-complete.

CR-0030: valid credentials for a verified UID linked to an existing account sign in directly from Firebase Web login or registration, without signup-only password policy, Terms, or name prompts. For a verified identity with no account, signup requires an explicit Terms-only confirmation unless registration already captured valid Terms for that attempt. A matching email, invalid credential, or provider error never authorizes an exchange as a different identity. Preserve existing route and account-status gates.

FR-AUTH-12 applies a separate Firebase exchange quota of 20/min per IP and a further 5/hour per IP on explicit Firebase signup. Disabled Firebase endpoints return `404 FEATURE_DISABLED` before debiting auth or global rate limits.

## 5. Data

`User`, `UserPreferences`, `AuthSession`, `UserActionToken`, `AuditLog` — see [domain-model.md §2](../business/domain-model.md#2-identity--account-phase-1).

## 6. API

| Method & path                    | Auth                      | Request schema                               | Response                    | Errors                                                         |
| -------------------------------- | ------------------------- | -------------------------------------------- | --------------------------- | -------------------------------------------------------------- |
| `POST /auth/register`            | Public                    | `RegisterSchema`                             | `201 AuthResultSchema`      | `AUTH_EMAIL_TAKEN`, `AUTH_TERMS_OUTDATED`, `VALIDATION_FAILED` |
| `POST /auth/login`               | Public                    | `LoginSchema`                                | `200 AuthResultSchema`      | `AUTH_INVALID_CREDENTIALS`                                     |
| `POST /auth/refresh`             | Public (cookie or body)   | `RefreshTokenSchema` (body optional for web) | `200 AuthResultSchema`      | `AUTH_REFRESH_INVALID`, `AUTH_REFRESH_REUSED`                  |
| `POST /auth/logout`              | Auth                      | —                                            | `204`                       | —                                                              |
| `POST /auth/logout-all`          | Auth                      | —                                            | `204`                       | —                                                              |
| `POST /auth/verify-email`        | Public                    | `VerifyEmailSchema` `{ token }`              | `200 AuthResultSchema`      | `AUTH_TOKEN_INVALID`                                           |
| `POST /auth/resend-verification` | Auth (unverified allowed) | —                                            | `202`                       | `AUTH_ALREADY_VERIFIED`, `RATE_LIMITED`                        |
| `POST /auth/forgot-password`     | Public                    | `ForgotPasswordSchema` `{ email }`           | `202`                       | `RATE_LIMITED`                                                 |
| `POST /auth/reset-password`      | Public                    | `ResetPasswordSchema` `{ token, password }`  | `204`                       | `AUTH_TOKEN_INVALID`                                           |
| `GET /auth/sessions`             | Auth                      | —                                            | `200 AuthSessionListSchema` | —                                                              |
| `DELETE /auth/sessions/:id`      | Auth                      | —                                            | `204`                       | `AUTH_SESSION_NOT_FOUND`                                       |
| `POST /auth/firebase` | Public, Web Origin only | `FirebaseExchangeSchema` | `200 AuthResultSchema`, Web cookie only | `AUTH_INVALID_CREDENTIALS`, `AUTH_EMAIL_NOT_VERIFIED`, `AUTH_EMAIL_TAKEN`, `AUTH_FIREBASE_SIGNUP_REQUIRED`, `AUTH_TERMS_OUTDATED`, `FEATURE_DISABLED` |
| `POST /auth/firebase/deletion-proof` | Current Web session | `FirebaseReauthSchema` | `201 FirebaseDeletionProofSchema` | `AUTH_INVALID_CREDENTIALS`, `AUTH_EMAIL_NOT_VERIFIED`, `FEATURE_DISABLED` |

`AuthResultSchema` = `{ accessToken, accessTokenExpiresAt, refreshToken?: string (non-web only), user: MeSchema }`. `MeSchema` is defined in `users` (id, email, displayName, role, status, emailVerified, userCategory, onboardingCompleted, preferences summary: locale, theme, timezone).

## 7. Realtime Events

None. On `logout-all` and on session revocation, the server disconnects affected sockets.

## 8. UI (web routes)

| Route                                        | Content                                                                       | States                                                         |
| -------------------------------------------- | ----------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `/login`                                     | Email, password, "Forgot password?", link to register                         | idle, submitting, invalid credentials, rate limited            |
| `/register`                                  | Display name, email, password with strength hints, Terms checkbox + link      | idle, submitting, email taken, validation errors               |
| `/verify-email/pending`                      | "Check your inbox" + resend button with cooldown                              | resend success/cooldown/limit                                  |
| `/verify-email?token=`                       | Auto-submits token                                                            | verifying, success → redirect, invalid/expired with resend CTA |
| `/forgot-password`, `/reset-password?token=` | Forms                                                                         | success, invalid token                                         |
| `/settings/security`                         | Change password (users feature), active sessions list with revoke, logout-all | —                                                              |

Legacy forms use `react-hook-form` + `zodResolver` with the shared schemas. Broker signup uses the shared exchange schema; no broker form renders outside the four approved Web auth routes. Errors are mapped from error codes to i18n messages.

## 9. Platform Notes

- **Extension:** popup login form (email/password) using the same endpoints with `X-Client-Type: EXTENSION`; tokens stored per [architecture/extension.md](../architecture/extension.md). No registration in the extension (links to web).
- **Android companion (P1):** login screen only; registration opens the web app. **P5:** full register/verify/reset flows natively (verification link opens web; app polls `GET /users/me`).
- **Camera companion:** never uses login; see device-pairing.

## 10. Acceptance Criteria

| ID         | Criterion                                                                                                                                                              |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-AUTH-01 | Registering with a new email returns 201, creates user + preferences, sends one verification email (visible in Mailpit), and sets the refresh cookie for web.          |
| AC-AUTH-02 | Registering with an existing email in different case returns 409 `AUTH_EMAIL_TAKEN`.                                                                                   |
| AC-AUTH-03 | An unverified user calling `POST /focus-sessions` receives 403 `AUTH_EMAIL_NOT_VERIFIED`.                                                                              |
| AC-AUTH-04 | Verifying with a valid token activates the account; reusing the token returns 410.                                                                                     |
| AC-AUTH-05 | Wrong password and unknown email produce identical 401 responses.                                                                                                      |
| AC-AUTH-06 | Refresh returns a new refresh token; using the previous one afterwards returns 401 `AUTH_REFRESH_REUSED` and revokes the family (the newest token also stops working). |
| AC-AUTH-07 | Forgot password returns 202 for unknown emails and sends no email.                                                                                                     |
| AC-AUTH-08 | Resetting the password revokes all existing refresh tokens.                                                                                                            |
| AC-AUTH-09 | The 6th login attempt within one minute for the same IP+email returns 429.                                                                                             |
| AC-AUTH-10 | No response body, log line, or error ever contains a password, password hash, raw refresh token (other than the issuing response), or raw action token.                |
| AC-AUTH-11 | Web e2e: register → verify (via Mailpit link) → onboarding page is shown.                                                                                              |
| AC-AUTH-12 | Verify Firebase exchange, legacy sign-in, no session on invalid or unverified tokens, no email auto-linking, current Terms, Web-only refresh, and provider revocation. Verify that both browsers preserve the document privacy boundary and that the provider return uses the existing JWT session. For CR-0027, test both providers with and without fresh pre-redirect Terms consent, and verify returning users sign in without accepting Terms again. For CR-0028, smoke-test local email signup/verification and returning sign-in, plus simulated Google and GitHub, without live provider requests. This does not qualify real providers. For CR-0029, verify return status/cleanup, verification and reset action codes, same-browser separate-tab completion, cross-device fallback, cancellation and expiry, and final auth-only CSP/no-store/no-referrer headers. For CR-0030, verify direct returning sign-in from both Web auth entry points, Terms and verification for new users without a name field, and the first-party onboarding transition; keep the legacy flow unchanged. |

## 11. Test Requirements

- Unit: token hashing/rotation logic, password policy schema, email normalization.
- API e2e (`apps/api/tests/auth.e2e.ts`): AC-AUTH-01…10 against real Postgres/Redis/Mailpit.
- Playwright: AC-AUTH-11, login/logout, forgot/reset happy path.
