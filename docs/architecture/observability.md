# Observability

> **Authority:** Logging, health checks, auditing, and error reporting. Scope is intentionally minimal (single VPS). OpenTelemetry, Prometheus, and Sentry are **not** used in Phases 1–5; adding them requires approval.

The CR-0029 email action document must not enter request telemetry or access logs with its query string. Suppress action-request URLs in Next's incoming request logger. The versioned Caddy runtime logger filters action-code and continuation query values and omits the referrer. Verify the deployed edge and any additional sink before rollout. Do not log `oobCode` or callback credentials.

## 1. Logging (API)

| Item                  | Decision                                                                                                                                                                                                     |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Library               | `nestjs-pino` (Pino) — JSON logs to stdout; `pino-pretty` only in development                                                                                                                                |
| Levels                | `LOG_LEVEL` env (`debug` dev, `info` prod)                                                                                                                                                                   |
| Request logging       | method, route pattern (not raw URL with ids/query), status, duration, `requestId`, `userId` (if authenticated), `clientType`                                                                                 |
| Correlation           | `X-Request-Id` (accepted or generated ULID), propagated into job data and socket handlers (`socketId`)                                                                                                       |
| Redaction (mandatory) | `req.headers.authorization`, `req.headers.cookie`, `res.headers["set-cookie"]`, `*.password`, `*.currentPassword`, `*.token`, `*.refreshToken`, `*.accessToken`, `*.idToken`, `*.githubAccessToken`, `*.proof`, `*.code`, `*.image`, `*.fcmToken`, `*.keys` |
| Bodies                | Never logged. Upload endpoints never log content.                                                                                                                                                            |
| PII                   | Emails only in audit logs and only hashed (SHA-256 with `AUDIT_HASH_SALT`) in failure logs                                                                                                                   |

Use the injected `PinoLogger`/Nest `Logger` with a context per class. `console.log` is forbidden in app code (ESLint `no-console` error, except scripts).

## 2. Logging (clients)

- Web: no remote logging. Errors surface through error boundaries (`global-error.tsx`, feature-level boundaries) with a "copy diagnostic info" button (request id, app version, route, error code).
- Screen checks and tab assistance: never log browser context, domain signals, titles, route templates, hashes, embeddings, frame buffers, prompts or outputs, even locally or on error. Exclude these payloads from proxy/APM traces, crash reports, test recordings and replay; use metadata-only metrics.
- Extension/Android: local logs only (Android `Timber` in debug builds; release builds strip debug logs).

## 3. Health

| Endpoint                   | Checks                                         | Used by                   |
| -------------------------- | ---------------------------------------------- | ------------------------- |
| `GET /api/v1/health`       | process up                                     | Docker healthcheck, Caddy |
| `GET /api/v1/health/ready` | `SELECT 1`, Redis `PING`, storage dir writable | deploy verification       |

Both are `@Public()`, excluded from throttling and request logs at `info`.

## 4. Audit Logs

`audit_logs` (domain-model §2.7) records security- and admin-relevant actions listed in feature specs (`AUTH_*`, `ACCOUNT_*`, `ADMIN_*`, `ENFORCEMENT_EMERGENCY_UNLOCK`). Written via `AuditService.record({ action, entity, entityId, details })` inside the same transaction as the action when possible. Retention: BR-DATA-02.

For sign-in method linkage (CR-0033), record an owner-scoped audit outcome without provider tokens, passwords, email addresses, raw provider errors or one-time linking state.

## 5. Job Monitoring

BullMQ failed jobs are kept (last 1000 per queue); the `maintenance` queue logs a summary each run (processed count, duration). A protected admin endpoint `GET /admin/system/queues` (counts per state) is available to admins.

## 6. Product Metrics

Success metrics (product/success-metrics.md: DAFH, session completion rate) are computed with SQL from `daily_stats` and `focus_sessions` by an admin-only endpoint `GET /admin/system/metrics?from&to` returning aggregates only (no per-user data). No third-party analytics SDKs in clients.
