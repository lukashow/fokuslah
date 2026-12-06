# Feature: Authentication

| Phase | Domain keys | Depends on | Rules                                                                                                                                                                                          |
| ----- | ----------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1    | `auth`      | —          | [user-lifecycle.md](../business/user-lifecycle.md), [permissions.md](../business/permissions.md) §2, [ADR 0006](../adr/0006-auth-strategy.md), [architecture/auth.md](../architecture/auth.md) |

## 1. Purpose

Let users securely create an account with email and password, verify their email, sign in on web, extension and Android, keep sessions alive with rotating refresh tokens, and recover access.

## 2. Scope

**In:** register, email verification (link), resend verification, login, refresh, logout, logout-all, forgot/reset password, change password (in `users`), list/revoke auth sessions, admin seeding, and explicit Web sign-in method linking (CR-0033).
**Out:** direct client OAuth tokens as app sessions, email-only auto-linking, merging existing accounts, Firebase-native Extension/Android login, 2FA, magic links, phone numbers, SSO. CR-0025 adds default-off Firebase Web identity exchange for email/password, Google and GitHub.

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
| FR-AUTH-15 | Firebase Web broker (CR-0025): verify issuer, signature, expiry and revocation in the pinned project, require verified email, and match by UID only. Under CR-0031, Web signup requires a verified identity and explicit submission of the combined display name and current Terms screen after verification or provider return; old pre-redirect consent is not accepted for automatic signup. Login never creates an account, a matching email alone never links, and no separate Fokuslah! password is created for Firebase-only users. Require a first-party Web refresh cookie; upstream credential revocation invalidates stale local sessions on refresh, including reuse grace. Legacy sign-in and recovery remain distinct. |
| FR-AUTH-16 | CR-0033: An ACTIVE Web owner may add Google, GitHub or email/password from Settings → Account → Sign-in methods. The status is derived from trusted local enrollment; unknown existing methods are not shown as disconnected. Return to Account after linking. Require recent original-account proof, a live owner-scoped Web session, a short-lived one-use attempt bound to that session and method, and verified matching email plus possession of the new method. Apply the same rule to legacy users and admins. Finish automatically once both checks pass: no second signup, name, Terms, local user or role change. Email/password for existing Firebase-only accounts is added with Firebase; do not copy passwords or remove legacy login and recovery. Keep both accounts unchanged on identity conflict. |

When CR-0026 is enabled, FR-AUTH-15 also accepts a server-confirmed, verified GitHub primary email that matches the email and GitHub account ID in the signed Firebase claims. Otherwise, keep the Firebase verification email for a reachable address; missing or GitHub no-reply addresses receive recovery guidance instead. A GitHub return on login that receives `AUTH_FIREBASE_SIGNUP_REQUIRED` may open the signup form but still requires explicit acceptance of current Terms. AC-AUTH-12 also covers both proof outcomes and the signup recovery.

CR-0029 and CR-0031: show localized progress during provider restoration, signup, and email-link checks in the browser's selected theme. The exact localized `/auth/action` document applies valid signup verification codes automatically. A password reset link opens the themed new-password form only after its one-time code is validated; it does not verify a signup, require a second email or issue a session. Show a retry path for invalid or expired links and keep public reset-request responses indistinguishable. The local emulator procedure is in the deployment runbook.

CR-0030 and CR-0031: valid credentials for a verified UID linked to an existing account sign in directly from either Web entry point, without signup-only password policy, Terms, or name prompts. A matching pending email identity may continue within five minutes of dispatch: sign an existing account in, or show **Finish account setup** without issuing a session. A link opened elsewhere verifies the email without signing that device in; if the pending flow was lost or expired, sign in to continue. Old stored consent cannot create an account. Clear pending state on successful exchange; a canceled, stale, or mismatched flow must not auto-complete.

FR-AUTH-12 applies a separate Firebase exchange quota of 20/min per IP and a further 5/hour per IP on explicit Firebase signup. Disabled Firebase endpoints return `404 FEATURE_DISABLED` before debiting auth or global rate limits.

## 5. Data

`User`, `UserPreferences`, `AuthSession`, `UserActionToken`, `AuditLog` — see [domain-model.md §2](../business/domain-model.md#2-identity--account-phase-1).

## 6. API

| Method & path                        | Auth                      | Request schema                               | Response                                | Errors                                                                                                                                                |
| ------------------------------------ | ------------------------- | -------------------------------------------- | --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /auth/register`                | Public                    | `RegisterSchema`                             | `201 AuthResultSchema`                  | `AUTH_EMAIL_TAKEN`, `AUTH_TERMS_OUTDATED`, `VALIDATION_FAILED`                                                                                        |
| `POST /auth/login`                   | Public                    | `LoginSchema`                                | `200 AuthResultSchema`                  | `AUTH_INVALID_CREDENTIALS`                                                                                                                            |
| `POST /auth/refresh`                 | Public (cookie or body)   | `RefreshTokenSchema` (body optional for web) | `200 AuthResultSchema`                  | `AUTH_REFRESH_INVALID`, `AUTH_REFRESH_REUSED`                                                                                                         |
| `POST /auth/logout`                  | Auth                      | —                                            | `204`                                   | —                                                                                                                                                     |
| `POST /auth/logout-all`              | Auth                      | —                                            | `204`                                   | —                                                                                                                                                     |
| `POST /auth/verify-email`            | Public                    | `VerifyEmailSchema` `{ token }`              | `200 AuthResultSchema`                  | `AUTH_TOKEN_INVALID`                                                                                                                                  |
| `POST /auth/resend-verification`     | Auth (unverified allowed) | —                                            | `202`                                   | `AUTH_ALREADY_VERIFIED`, `RATE_LIMITED`                                                                                                               |
| `POST /auth/forgot-password`         | Public                    | `ForgotPasswordSchema` `{ email }`           | `202`                                   | `RATE_LIMITED`                                                                                                                                        |
| `POST /auth/reset-password`          | Public                    | `ResetPasswordSchema` `{ token, password }`  | `204`                                   | `AUTH_TOKEN_INVALID`                                                                                                                                  |
| `GET /auth/sessions`                 | Auth                      | —                                            | `200 AuthSessionListSchema`             | —                                                                                                                                                     |
| `DELETE /auth/sessions/:id`          | Auth                      | —                                            | `204`                                   | `AUTH_SESSION_NOT_FOUND`                                                                                                                              |
| `POST /auth/firebase`                | Public, Web Origin only   | `FirebaseExchangeSchema`                     | `200 AuthResultSchema`, Web cookie only | `AUTH_INVALID_CREDENTIALS`, `AUTH_EMAIL_NOT_VERIFIED`, `AUTH_EMAIL_TAKEN`, `AUTH_FIREBASE_SIGNUP_REQUIRED`, `AUTH_TERMS_OUTDATED`, `FEATURE_DISABLED` |
| `POST /auth/firebase/deletion-proof` | Current Web session       | `FirebaseReauthSchema`                       | `201 FirebaseDeletionProofSchema`       | `AUTH_INVALID_CREDENTIALS`, `AUTH_EMAIL_NOT_VERIFIED`, `FEATURE_DISABLED`                                                                             |
| `POST /auth/firebase/linking/methods` | Active Web owner | — | `200 FirebaseLinkMethods` | `FEATURE_DISABLED`, `FORBIDDEN` |
| `POST /auth/firebase/linking/start` | Active Web owner; fresh original proof | `FirebaseLinkStartSchema` | `201 FirebaseLinkAttempt` | `AUTH_INVALID_CREDENTIALS`, `AUTH_LINK_CONFLICT`, `FEATURE_DISABLED`, `RATE_LIMITED` |
| `POST /auth/firebase/linking/complete` | Same active Web session | `FirebaseLinkCompleteSchema` | `204` | `AUTH_TOKEN_INVALID`, `AUTH_INVALID_CREDENTIALS`, `AUTH_LINK_CONFLICT`, `FEATURE_DISABLED`, `RATE_LIMITED` |

`AuthResultSchema` = `{ accessToken, accessTokenExpiresAt, refreshToken?: string (non-web only), user: MeSchema }`. `MeSchema` is defined in `users` (id, email, displayName, role, status, emailVerified, userCategory, focusAims, onboardingCompleted, onboarding { completed, nextStep }, preferences summary: locale, theme, timezone).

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
| AC-AUTH-12 | Verify Firebase exchange, unchanged legacy sign-in, no session on invalid or unverified tokens, no email auto-linking, current Terms, Web-only refresh, and provider revocation. In Chromium and Firefox verify auth-only CSP/no-store/no-referrer, provider return progress and cleanup, direct returning sign-in from both auth entry points, same-browser email verification, cross-device fallback, cancellation and expiry. For CR-0031, verify no session before explicit name and Terms submission, ignored old consent, Light/Dark/System loading, an outlined Sign in link on recovery, and one-use password reset on the themed first-party form after code validation. No account-existence disclosure or session on reset. Local email and simulated social checks do not qualify live providers. |
| AC-AUTH-13 | CR-0033: In Chromium and Firefox an existing email/password owner can link GitHub and then sign in with either method to the same user ID/data. Also cover Google↔GitHub, social→email/password, and a legacy admin retaining both login paths and its role. Reject email-only/mismatched/unverified claims, other-account and concurrent claims, non-Web or revoked sessions, late/replayed attempts, and pending deletion. Cancelled links and flag-off mode preserve existing sign-ins; ordinary Settings pages do not load the external auth SDK. |

## 11. Test Requirements

- Unit: token hashing/rotation logic, password policy schema, email normalization.
- API e2e (`apps/api/tests/auth.e2e.ts`): AC-AUTH-01…10 against real Postgres/Redis/Mailpit.
- Playwright: AC-AUTH-11, login/logout, forgot/reset happy path.
