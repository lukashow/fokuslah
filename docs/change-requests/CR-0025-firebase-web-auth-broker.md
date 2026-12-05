# CR-0025: Firebase Web authentication broker

| Field | Value |
| --- | --- |
| Status | APPLIED |
| Requested by | User (chat) |
| Date | 2026-12-04 |
| Phase | P1, default-off |
| Type | NEW_FEATURE · TECH_DECISION |
| Breaking for implemented clients | No; legacy endpoints and sessions remain compatible |

## 1. Request (verbatim)

> Decision 1: Do NOT add a separate "Set Fokuslah! password" flow — keep Firebase as the single login method for new Web users to avoid two-password confusion (existing legacy password login stays intact for existing accounts; Extension/Android login for Firebase-only users will be handled in a separate follow-up).
> Decisions 2, 3, and 4: Approved as recommended.
>
> Record these decisions in CR-0025 and ADR 0032 and proceed with implementation and verification on a separate checkout of work/from-origin-master. No push.

## 2. Scope

Offer Firebase email/password, Google and GitHub on Web only. Exchange a verified ID token for the current Fokuslah! Web session. New users accept current Terms and supply a display name. CR-0027 adds an explicit social signup action before redirect that may reuse the provider display name. Existing accounts are never attached by email. No local password is created for Firebase users. The legacy Web password sign-in and recovery paths remain for existing accounts. Do not change Extension, Android, FCM, realtime or monitoring.

## 3. Decisions

1. Firebase is the sole credential for new Web accounts when the broker is enabled. No local set-password feature. Legacy clients are unchanged and Firebase-only accounts do not sign in on them.
2. Allow the modular SDK only on the four localized auth pages. [CR-0029](./CR-0029-first-party-email-actions.md) extends the exception to the exact localized email action document. Serve the provider's reserved auth helper through a fixed-project, same-origin transparent proxy. Limit third-party CSP directives to the necessary auth origins; ordinary pages keep the current PRV-09 boundary.
3. Settings redirects passwordless deletion confirmation to localized login. Require a recently authenticated, verified Firebase ID token for the same linked UID and issue a one-use confirmation bound to the current Fokuslah! user, session and action. Keep legacy password confirmation.
4. Do not remove the provider account during the grace period. At final purge, retain the pending local account and UID until the provider confirms deletion or absence; retry transient failures.

## 4. Impact Analysis

| Order | Files | Change |
| --- | --- | --- |
| 1 | Product scope; domain model, feature limits and user lifecycle | Web credential source, nullable local password, recent confirmation and purge |
| 2 | Auth and users specs | Add broker exchange and deletion endpoints and their acceptance criteria |
| 3 | ADR 0032; ADR 0006; auth, database, overview, deployment, PRV-09 | Narrow approved architecture and provider requirements |
| 4 | Roadmap, project state and changelog | Record default-off implementation and live readiness gates |

The migration is additive for existing accounts. Both flags stay off; the real provider is never required in CI. Production setup requires a pinned Firebase project, owned callback domain, and authorized providers. Retain Firebase's default hosted email action handler per CR-0026. Keep identity and account data intact during rollback, and preserve an access path for any Firebase-only users. Existing sessions are not Firebase sessions.

## 5. Application Log

Approved and applied to the specifications on 2026-12-04. The two additive migrations preserve existing account credentials and refresh sessions. The approval does not enable either feature flag, authorize deployment, or clear real-provider staging acceptance. Local PostgreSQL migrations, 7 broker and 26 legacy API acceptance tests, and 10 Chromium/Firefox privacy checks passed. The browser fixture intercepts provider requests; it does not qualify delivery, real callbacks, or an upstream purge.
