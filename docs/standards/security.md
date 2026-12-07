# Security & Privacy Standards

> Keywords MUST / MUST NOT are normative. Security-sensitive changes (auth, authorization, monitoring, storage, enforcement, AI prompts) MUST be called out in the task report.

## 1. Authentication & Sessions

- Follow [architecture/auth.md](../architecture/auth.md) exactly; do not introduce new token types, storage locations, or auth strategies (CR-0025 adds a Web-only identity broker, not a new application session format).
- Passwords: bcrypt cost 12; never logged, returned, or stored in plaintext anywhere (including tests' snapshots).
- Tokens (refresh, action, pairing, invite codes) are stored **hashed** (SHA-256) and compared in constant time where compared in code.
- Generic error responses for credential and token failures (no account enumeration).

CR-0046 adds one randomly generated reusable sign-in credential per account, not a session format. Store only its hash and proof provenance. Do not log it, include it in URLs, persist it in browser storage, or show it in the status response. Require recent approved proof for issuance and replacement and retain existing login rate limiting and failure responses.

## 2. Authorization

- Default deny: global `JwtAuthGuard` + `AccountStatusGuard`; `@Public()` only for endpoints listed as Public in specs.
- Ownership enforced in repository queries (permissions.md §3); foreign ids in bodies verified.
- Admins have no special access to user data.
- Every new endpoint's e2e test includes a cross-user access case returning 404.

## 3. Input Handling

- Validate every external input with Zod at the boundary: HTTP (DTOs), sockets (event schemas), runtime messages (extension), job payloads, AI outputs, env vars, JSON columns.
- Normalize domains/URLs with the shared validators and the offline suffix list ([ADR 0027](../adr/0027-offline-registrable-domains.md)); never pass user URLs to server-side fetches (no SSRF surface: the API never fetches user-provided URLs).
- File uploads: memory storage, size limits per route, content sniffing, allowlisted MIME types, never executed or served inline.
- No dynamic code evaluation (`eval`, `new Function`), no `dangerouslySetInnerHTML` (except sanitized-at-build static content, requires review note).

## 4. Transport & Headers

- HTTPS everywhere in production (Caddy); HSTS.
- API: `helmet` defaults, CORS allowlist from `CORS_ORIGINS` (no `*` with credentials), cookies `httpOnly`, `Secure`, `SameSite=Lax`.
- Web: CSP and headers per architecture/frontend.md §12.
- Rate limiting via `@nestjs/throttler` with Redis storage. Defaults: 120 req/min per user (authenticated) — CR-0021: authenticated **read-only** requests (`GET`/`HEAD`/`OPTIONS`) are not throttled at all, and authenticated **write** requests get the doubled budget (240 req/min per user) — 60/min per IP (anonymous, unchanged); stricter per-route limits in feature specs. `POST /auth/refresh` resolves 60/min per auth session while the presented token maps to a live session, 30/min otherwise. Per-IP limits resolve the client through `TRUST_PROXY` (default `loopback`): trust `X-Forwarded-For` only from the known reverse proxy, never from the public edge.

## 5. Privacy of Monitoring Data (product-critical)

| ID     | Rule                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| PRV-01 | Camera frames, landmarks, and embeddings MUST NOT leave the device (BR-DATA-01).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| PRV-02 | Screen frames are sent only to `POST /screen-checks`, held in memory, forwarded only to the configured AI provider, never persisted, logged, cached, or included in error reports. Only the bounded non-reconstructible worker-RAM derivative exception in BR-SCR-12 is permitted; no frame, thumbnail, raw RGB or reversible signature. No derived data in telemetry, transport or persistence.                                                                                                                                                                                                                                           |
| PRV-03 | Camera and SCREEN monitoring each require explicit versioned consent and visible indicators while active (status chips + browser indicators), independently of enrichment. Revocation immediately stops the affected processing. Enrichment requires an additional current opt-in: revoke it to purge context and stop enrichment without stopping separately authorized base SCREEN. Revoking SCREEN stops both.                                                                                                                                                                                                                          |
| PRV-04 | Ordinary tab signals are registrable-domain only. Exception: BR-SCR-13 permits a separately consented, transient, redacted route template, page category and bounded safe-template title for a supported site in one live prompt. In bound mode enforce BR-SCR-14 before sampling or injection. Only a separately consented unbound session under BR-SCR-15 may sample unknown browser context locally and dispatch under BR-SCR-17; this exception grants no tab signals, enrichment or injection; send no private site identity. Never collect body/form text, raw paths/URLs or arbitrary titles. Never persist, log or replay context. |
| PRV-05 | Android collects only package names for blocked attempts and counts for suppressed notifications; never notification content.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| PRV-06 | Room participants see others' distraction state only if that user opted in (`shareFocusStatusInRooms`). Room media is never recorded.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| PRV-07 | AI prompts contain the minimum data (architecture/ai.md §4); provider accounts must have training on API data disabled.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| PRV-08 | Retention and deletion per BR-DATA-02 and user-lifecycle.md §3; exports and deletions cover all user data.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| PRV-09 | Clients make **no third-party network requests** (icons, fonts, scripts, styles, models, images, analytics). Allowed origins: the app/API/realtime origins, self-hosted LiveKit (P4), Google FCM on Android, and `www.youtube-nocookie.com` only after the user selects a YouTube background (ADR 0019). The screen worker and its model/ONNX/WASM assets must stay on the app origin. CR-0025 permits narrowly scoped Firebase Auth requests on localized login, register, forgot-password, verify-email and exactly `/[locale]/auth/action` (CR-0029), and the fixed-project same-origin auth helper. Provider navigation is user initiated. CR-0033 keeps ordinary Settings first-party; any linking provider calls are confined to the isolated Web auth document. CR-0028 permits the validated HTTP loopback Auth Emulator origin and the SDK redirect bootstrap scripts listed in ADR 0033 on those auth documents in Web development only. No cloud Auth fallback or production exception is added. No Firebase SDK/network traffic on ordinary pages. Verified by CSP and the Playwright `no-external-requests` test.                                                                                                                                                                   |

## 6. Secrets & Configuration

- MUST NOT commit secrets, real credentials, API keys, or `google-services.json`/keystores. Use `.env` (git-ignored) and CI secrets.
- MUST NOT add default secret values in code; env validation fails if missing.
- Client bundles receive only `NEXT_PUBLIC_*` / `WXT_*` values, which must never be secrets.
- Test-only switches (`E2E_SHORT_TIMERS`, `NEXT_PUBLIC_MONITORING_TEST_SOURCE`, `AI_PROVIDER=mock`, low `BCRYPT_COST`) MUST be rejected or ignored when `NODE_ENV=production`.

## 7. Data Storage

- Files encrypted at rest (architecture/storage.md); encryption keys never stored with backups.
- Sensitive DB fields: `fcmToken`, push subscription keys — never returned to clients other than the owning device; excluded from exports' secret parts (export includes that a subscription exists, not its keys).
- Logs: redaction list in architecture/observability.md §1 is mandatory.

## 8. Dependencies

- Only approved dependencies (architecture/overview.md §8); new ones need justification (maintenance, size, license MIT/Apache-2.0/BSD/ISC preferred; no GPL/AGPL in shipped code).
- `pnpm audit --prod` must show no high/critical vulnerabilities on `main`; Dependabot/Renovate PRs are reviewed by humans.

## 9. Extension & Android Specifics

- Extension: no remote code. Only the consented, isolated, token-free top-frame nudge script per FR-ENF-13; no body scraping. Use minimal permissions (architecture/extension.md §3), validate runtime messages and sender.
- Android: no `QUERY_ALL_PACKAGES`; AccessibilityService limited to window-state events; prominent disclosure before enabling; tokens encrypted with Keystore; `android:allowBackup="false"` for token storage (`dataExtractionRules` excluding DataStore files).

## 10. Security Review Checklist (include in report for sensitive changes)

- [ ] Auth/ownership enforced and tested (cross-user 404)
- [ ] Inputs validated with shared schemas
- [ ] No secrets/PII/media in logs, errors, or responses
- [ ] Rate limits applied where abuse is possible
- [ ] Privacy rules PRV-01…08 unaffected or updated with approval

Under PRV-02/03/04/09 an inter-sample grayscale block grid is a thumbnail, even if kept only in worker RAM. Keep exact grid comparisons on synthetic fixtures. Do not release any retained non-image signature until its privacy review passes. Only sample after bound eligibility proof; purge on invalidation, and expose no detector derivatives in logs, network, storage or the Focus Timeline.

CR-0035: Account avatars are explicitly supplied profile files, not monitoring images. The API accepts only a bounded fixed-size raster, emits its own metadata-free PNG, enforces ownership and stores it encrypted. The ordinary Account document makes no provider requests.

**CR-0051:** Ready defaults never grant camera/screen consent, request browser permission or capture media on entry to Focus. PRV-01 and the existing per-session SCREEN consent requirements are unchanged.
