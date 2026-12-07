# Authentication Architecture

> **Authority:** Token formats, lifetimes, storage per client, rotation and revocation. Decision: [ADR 0006](../adr/0006-auth-strategy.md) (stateless JWT access + hashed rotating refresh tokens). **Legacy email/password plus default-off Web Firebase broker** (CR-0025, [ADR 0032](../adr/0032-firebase-web-auth-broker.md)). The broker issues the same Web JWT and refresh cookie. Firebase tokens do not authorize ordinary API or realtime requests. Feature behavior: [features/auth.md](../features/auth.md).

## 1. Credentials

| Item                | Implementation                                                                           |
| ------------------- | ---------------------------------------------------------------------------------------- |
| Password hashing    | `bcrypt`, cost 12 (`BCRYPT_COST` env for tests may lower to 4 only when `NODE_ENV=test`) |
| Password policy     | 8–72 chars, ≥ 1 letter and ≥ 1 digit (`PasswordSchema` in `@fokuslah/schemas/auth`)      |
| Email normalization | `trim().toLowerCase()`; unique index on `users.email`                                    |

## 2. Tokens

| Token                      | Format                                                 | Lifetime                                   | Storage (server)                               |
| -------------------------- | ------------------------------------------------------ | ------------------------------------------ | ---------------------------------------------- |
| Access token               | JWT HS256 signed with `JWT_ACCESS_SECRET` (≥ 32 bytes) | 15 min (`JWT_ACCESS_TTL`)                  | Not stored                                     |
| Refresh token              | 32 random bytes, base64url, opaque                     | 30 days sliding (`REFRESH_TOKEN_TTL_DAYS`) | `auth_sessions.refreshTokenHash` = SHA-256 hex |
| Companion access token     | JWT HS256 (same secret) with `ctp: CAMERA_COMPANION`   | until bound session ends, max 12 h         | `auth_sessions` row (no refresh)               |
| Email verification / reset | 32 random bytes base64url                              | 24 h / 30 min                              | `user_action_tokens.tokenHash` SHA-256         |
| Pairing codes              | 8 chars Crockford Base32                               | 120 s                                      | `pairing_codes.codeHash` SHA-256               |

### 2.1 Access token claims

```json
{
  "sub": "<userId>",
  "sid": "<authSessionId>",
  "role": "USER",
  "st": "ACTIVE",
  "ctp": "WEB",
  "fsid": null,
  "iat": 0,
  "exp": 0,
  "iss": "fokuslah-api",
  "aud": "fokuslah"
}
```

`st` = account status at issuance; the `AccountStatusGuard` additionally re-checks the DB status at most once per minute per user (cached in Redis) so deletion requests take effect without waiting for expiry. `fsid` is set only for companions.

### 2.2 Refresh rotation & reuse detection

1. Client calls `POST /auth/refresh` with the refresh token (cookie for web, body for others).
2. Server hashes it and looks up the `auth_sessions` row in a transaction (`FOR UPDATE`).
3. If not found → check `auth_session_rotations` history table (keeps previous hashes for 30 days): if found, the token was **reused** → revoke all sessions with the same `familyId` (`revokedReason = REUSE_DETECTED`), audit, return `401 AUTH_REFRESH_REUSED`.
4. If found but revoked/expired → `401 AUTH_REFRESH_INVALID`.
5. Else generate a new refresh token, move the old hash to history, store the new hash, extend `expiresAt`, update `lastUsedAt`, issue a new access token.
6. Concurrency grace: if two refreshes with the same token arrive within 10 s (common with multiple tabs), the second receives the same new token pair (cached in Redis for 10 s keyed by old hash) instead of triggering reuse detection.

CR-0031: Firebase Web sends verified identities through `LOGIN` to find an existing UID-linked account. A new identity submits `SIGNUP` only from the combined display-name and Terms form. Pending email state is scoped to a UID, project and expiry; older consent in that state is ignored. The first-party password-reset form validates the provider code before accepting a new password and does not issue a session. Accounts created without a name under CR-0030 retain the resumable same-origin profile step.

For Firebase-linked accounts (CR-0025), the refresh cookie must come from the configured first-party Web origin. Store the Firebase `auth_time` on session creation, not rotation. Before rotation and grace replay, check the provider's current valid-since timestamp and disabled/deleted state. Revoke stale sessions and disconnect their sockets on detection; legacy refresh does not call Firebase.

CR-0033 keeps Firebase-origin refresh checks on Firebase-origin Web sessions. Existing password-origin Web, extension and Android sessions on a legacy account retain password-origin behavior after linking. The broker must admit only an approved provider after explicit linkage; Firebase-side attachment alone must not grant new Fokuslah! access. Ordinary Settings only initiates a first-party handoff. CR-0037 retires the separate legacy login and forgot-password entries when the Web broker is enabled; it does not change the legacy API, compatible clients, stored credentials, or the flag-off Web fallback.

CR-0040 / [ADR 0036](../adr/0036-mailbox-confirmed-web-linking.md) defines a separate public Web linking path based on verified mailbox possession. Its API release gate, `FEATURE_FIREBASE_MAILBOX_LINKING`, defaults off independently of Settings linking. Public linking is not available until the mailbox challenge, provider-proof feasibility checks, and owner-bound completion are implemented and locally verified.

CR-0041 adds default-off, same-browser sign-in continuation after an explicit, successful mailbox confirmation. The server binds an opaque browser cookie to the confirmation hash before delivering email. Only confirmation in that browser can promote the binding to a short-lived one-use proof. A separate Web POST consumes it, validates the original owner and exact provider against current local and upstream records, and issues the ordinary Web session with Firebase-origin revocation tracking. An existing session is never replaced by this path.

CR-0046 / [ADR 0041](../adr/0041-shared-permanent-sign-in-token.md) supersedes Web emailed sign-in and first-password setup. Google and GitHub remain the only Web registration methods. Existing password accounts, including operators, retain sign-in during transition. Social linking still requires the established provider and mailbox or owner proof.

An active Web owner with recent direct sign-in proof can issue one reusable Web and Extension credential. Store a hash and any upstream proof timestamp on the owner row. Status reads disclose only whether a token is configured. Generation is allowed only if there is no current hash; rotation requires an explicit regeneration request. An atomic hash comparison prevents stale or simultaneous requests from overwriting the token without seeing the current state. The credential does not replace ordinary access/refresh sessions or upstream revocation checks.

For enabled CR-0026 sign-in, the broker checks `/user` and `/user/emails` at GitHub using the short-lived provider credential. These are server-side calls only, with a shared timeout and redirects denied. The password and account-linking rules in FR-AUTH-15 remain unchanged.

CR-0034 exposes trusted method status in first-party Account settings; initiating a connection navigates to the existing isolated auth document.

CR-0029: the first-party email action document ignores query-supplied project configuration and validates action type and code against the pinned project. A notification between same-origin tabs wakes the original waiting tab but carries no identity or credentials and grants no access. Only the matching verified SDK user with a fresh ID token can exchange; signup additionally requires saved, current explicit Terms. Stop waiting and clear pending state immediately after exchange; a link tab uses an existing first-party session only if it belongs to the verified account.

## 3. Client Token Handling

| Client           | Access token                                      | Refresh token                                                                                            | Notes                                                                                                                                    |
| ---------------- | ------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Web              | Memory only (Zustand `auth` store, not persisted) | httpOnly cookie `fk_rt`, `Secure` (except localhost), `SameSite=Lax`, `Path=/api/v1/auth`, max-age = TTL | Plus non-secret hint cookie `fk_auth=1` (`Path=/`, not httpOnly) used only by `proxy.ts` for redirect UX. On load: `POST /auth/refresh`. |
| Extension        | `browser.storage.session`                         | `browser.storage.local` (never exposed to content scripts; no content scripts hold tokens)               | Header `X-Client-Type: EXTENSION`                                                                                                        |
| Android          | Memory + encrypted DataStore                      | Encrypted DataStore (Tink AEAD, Keystore key)                                                            | Header `X-Client-Type: ANDROID`                                                                                                          |
| Camera companion | Android app memory only (not persisted)           | none                                                                                                     | Host makes a new Companion Offer                                                                                                         |

The web app reaches the API **same-origin** (`/api/*` via Next.js rewrites in dev, Caddy in prod), so the cookie needs no cross-site settings. Socket.IO in dev connects directly to `NEXT_PUBLIC_REALTIME_URL` using the bearer token (no cookie needed).

### 3.1 SDK refresh middleware

`@fokuslah/sdk` exports `createApiClient({ baseUrl, getAccessToken, refresh, onAuthFailure })`. Its `openapi-fetch` middleware attaches the bearer token, and on `401 UNAUTHENTICATED` performs a single-flight refresh (one in-flight promise shared by concurrent requests) and retries once.

## 4. Guards & Decorators (API)

| Decorator / Guard                               | Purpose                                                                                                                                                                                                     |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `JwtAuthGuard` (global)                         | Verifies access token; attaches `CurrentUser { id, role, status, authSessionId, clientType, focusSessionId? }`                                                                                              |
| `@Public()`                                     | Skips `JwtAuthGuard`                                                                                                                                                                                        |
| `AccountStatusGuard` (global)                   | Applies status gates from permissions.md §2                                                                                                                                                                 |
| `@AllowUnverified()`, `@AllowPendingDeletion()` | Opt-in exceptions to status gates                                                                                                                                                                           |
| `@Roles('ADMIN')` + `RolesGuard`                | Admin endpoints                                                                                                                                                                                             |
| `@ClientTypes('ANDROID')`                       | Restricts endpoints to client types (e.g. Companion Offer accept, lockdown code claim) read from the signed `ctp` claim, not the request header; companions are denied everywhere unless explicitly allowed |
| `@CurrentUser()`                                | Param decorator returning `CurrentUser`                                                                                                                                                                     |

## 5. Secrets & Environment

| Variable                        | Purpose                                                                                                                                                                                                             |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `JWT_ACCESS_SECRET`             | HS256 signing key, **required in every environment** (single line, ≥ 32 bytes — the API refuses to start without it); rotate by deploying a new value (all access tokens become invalid; refresh continues to work) |
| `JWT_ACCESS_TTL`                | default `15m`                                                                                                                                                                                                       |
| `REFRESH_TOKEN_TTL_DAYS`        | default `30`                                                                                                                                                                                                        |
| `COOKIE_SECURE`                 | `true` in production                                                                                                                                                                                                |
| `TERMS_VERSION`                 | current Terms version string                                                                                                                                                                                        |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | seed only                                                                                                                                                                                                           |

`REFRESH_TOKEN_SECRET` and `JWT_EXPIRATION` from the scaffold `.env.example` are **replaced** by the variables above.

For the opt-in local broker (CR-0028, [ADR 0033](../adr/0033-local-firebase-auth-emulator.md)), validate the Admin SDK emulator host at startup even when the broker is off. Only an explicit loopback host in development/test permits a project-only Admin app. The API rejects the variable in production. The browser may use the emulator only in a development auth document. The broker still requires verified email, UID matching, and explicit signup with Terms, and still issues ordinary Fokuslah! sessions. See the [local runbook](./deployment.md#local-firebase-auth-emulator-cr-0028).

## 6. Revocation Matrix

| Event                      | Revoked                     |
| -------------------------- | --------------------------- |
| Logout                     | Current auth session        |
| Logout-all, password reset | All auth sessions of user   |
| Password change            | All except current          |
| Deletion request           | All except current; devices |
| Device removed             | That device's auth session  |
| Refresh reuse              | Entire family               |
| Session end                | Bound companion sessions    |

CR-0035: The Account link target is selected before entering the isolated auth document. Record verified method provenance server-side; only explicit, recently validated original password proof can be reused for a legacy session. Existing Firebase identities may need re-authentication to restore their original provider session.
