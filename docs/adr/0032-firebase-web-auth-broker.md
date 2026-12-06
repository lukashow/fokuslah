# ADR 0032: Firebase as a Web authentication broker

## Context

Approved with CR-0025 on 2026-12-04. Supersedes the email/password-only decision in ADR 0006; retains its JWT and refresh-session architecture.

## Decision

Use one pinned Firebase Authentication project for Web email/password, Google and GitHub. Use the existing Admin SDK from a dedicated named application and Auth credentials; never reuse or alter FCM configuration implicitly. Verify ID tokens with revocation checks; require a nonempty valid email and verified claim. Link by UID only; an existing email without that link is a conflict. Only explicit signup with current Terms may create a new ACTIVE account. Never issue a local password for a Firebase account.

Issue existing Fokuslah! Web sessions only. Do not persist Firebase tokens as application session state. Keep the modular browser SDK confined to localized login, register, forgot-password, verify-email and the exact `/[locale]/auth/action` document (CR-0029). Separate HTML document roots force full page navigation across the Firebase CSP boundary. The fixed-project same-origin `/__/auth/` helper proxy is limited to the approved provider's helper resources. Provider-hosted sign-in is user-initiated. Ordinary app pages must neither load Firebase Auth nor make Firebase requests. Both provider gates are off by default.

Settings sends Firebase deletion reauthentication to login. Verifying a recent credential for the same stable UID yields an expiring one-use, action- and session-bound server proof. Preserve password confirmation for legacy users. At final purge, retain retryable local state until the external deletion completes or the provider reports the UID absent.

CR-0026 adds independently default-off GitHub proof. After validating the Firebase ID token and its revocation state, the API requires the same signed GitHub account ID and a verified primary GitHub email matching the Firebase email. Forward only the short-lived `user:email` credential to the same-origin broker; do not persist or log it. Unconfirmed proof falls back to Firebase email verification. A GitHub login return can reopen explicit signup but cannot create an account without the current Terms. The CR-0026 rollout used the default hosted email action handler. CR-0029 adds a first-party opt-in handler after separate rollout qualification. A pending identity retains only the SDK's tab-scoped session and tightly scoped signup metadata for at most five minutes; the app session still comes exclusively from the existing broker.

## Consequences

No changes to Extension, Android, realtime, monitoring, JWT formats or refresh-family rotation. Firebase-origin refresh requires a first-party Web cookie and re-checks the provider's invalidation timestamp against the original authentication time before issuing tokens, including grace replays. A reset, disabled user, or deleted UID revokes a stale local session on its next refresh; access tokens already issued retain the normal short lifetime. Provider outages deny Firebase refresh without revoking the local session. Legacy refresh makes no provider calls. Firebase-only accounts are Web-only until a separately approved client follow-up. Preserve identity mappings and continued access for Firebase-only accounts when planning rollback. Configure production provider callbacks and privacy disclosures separately; mock auth tests do not establish real provider acceptance.

## Alternatives considered

Replacing Fokuslah! sessions or enabling Firebase globally: rejected. Duplicating or synchronizing passwords: rejected. Automatic email linking: rejected. CR-0033 adds an owner-authorized linking flow after proof of both sign-in methods; email equality remains a check, not proof of authorization.

CR-0027 previously allowed an explicit social signup action before provider redirect on Web registration only. Its same-tab intent expired after five minutes and was bound to the provider, Terms version and a non-secret attempt identifier in the return URL. Under CR-0030, then-current clients omitted the name during signup and collected it after session issuance. Existing UID-linked users sign in directly from either auth entry point.

CR-0031 supersedes that Web signup order: a provider identity can be verified before accepting app Terms, but the app creates no account or session until the verified user explicitly submits their name and current Terms together. The existing broker operation, required Terms, and UID-only authorization do not change; legacy CR-0030 accounts retain resumable naming. The first-party reset link proves inbox access for that operation only and never grants an app session.
