# CR-0047: Retire legacy password sign-in

| Field | Value |
| --- | --- |
| Status | APPROVED |
| Requested by | Project requester |
| Date | 2026-12-07 |
| Phase | P1 (Web auth, Extension and Android handoff) |
| Type | REMOVAL |
| Breaking for implemented code | Yes — existing account passwords stop signing in |

## 1. Request (verbatim)

> i dont want "use an existing password" , the database had been reset, delete all the email and password related stuff

## 2. Interpretation

- Remove the Web password-mode toggle, original-password entry and sign-in password recovery UI once replacement access is verified. Do not restore password registration or setup.
- Keep Google/GitHub signup and sign-in. Keep the account email field for email plus shared sign-in token. Keep email verification and confirmation for the independent flows that still require them.
- Retire legacy local and Firebase password authentication and password management on supported clients after verifying operator access, Android browser handoff, and the published Extension. Do not remove the shared token endpoint or its compatibility request field just because it is named password.
- Do not delete or rewrite database rows, credentials, migrations or external identity-provider users in this change. Any future column removal needs separate approval and a migration plan.

## 3. Decisions

| # | Question | Proposed decision | Decided by |
| --- | --- | --- | --- |
| 1 | What remains on Web Login? | Google, GitHub, and email plus sign-in token only. | Requester approved on 2026-12-07 |
| 2 | How do operators and Android users sign in? | Validate a verified non-password operator bootstrap with no implicit role grants, plus the existing Android browser handoff, before retiring old auth. | Requester approved on 2026-12-07 |
| 3 | How does the published Extension remain compatible? | Keep the existing login wire shape and accept a shared token in its credential field. A popup label change is separate from the server cutover. | Requester approved on 2026-12-07 |

## 4. Impact Analysis

### 4.1 Documentation edits (in apply order)

| # | File & section | Edit | New/changed IDs |
| --- | --- | --- | --- |
| 1 | [Product scope](../product/scope.md), [glossary](../business/glossary.md), [permissions](../business/permissions.md), [user lifecycle](../business/user-lifecycle.md) | Remove active password sign-in and recovery assumptions; preserve lifecycle and operator authorization invariants. | Preserve existing IDs |
| 2 | [Auth](../features/auth.md), [Users](../features/users.md), [Android app](../features/android-app.md), [Admin](../features/admin.md) | Define the kept login surfaces, supported operator bootstrap, and retired password actions and endpoints. | Amend affected requirements including FR-AUTH-01, FR-AUTH-17 and FR-AUTH-18 |
| 3 | [ADR 0041](../adr/0041-shared-permanent-sign-in-token.md), [Auth architecture](../architecture/auth.md), [Deployment](../architecture/deployment.md), [Security](../standards/security.md) | Supersede the password transition only; document compatibility, proof, rollout and rollback. | New ADR before implementation |
| 4 | [Roadmap](../ROADMAP.md), [Project state](../PROJECT_STATE.md), [Changelog](../CHANGELOG.md), [CR index](./README.md) | Track cutover gates and verification evidence. | M1-04 and affected client follow-ups |

### 4.2 Code & roadmap impact

| Area | Impact |
| --- | --- |
| Web | Remove password mode and password-management entry points; retain the token form and separate social flows. |
| API and tooling | Retire password auth and recovery only after a non-password operator path is verified. Do not remove the shared token exchange or loosen authentication proof. |
| Extension and Android | Test the installed Store build with a shared token and run the Android browser handoff without a password. Preserve existing session and role safeguards. |
| Database | No destructive operation or column drop. A Postgres reset does not establish that Firebase identities were reset. |
| Acceptance | Google/GitHub sign in, Web and Extension accept the same token, a legacy password alone is rejected, Android handoff and verified admin access still work, and no password reset or change action remains available after the cutover. |

### 4.3 Risks & open points

- CR-0046 and ADR 0041 explicitly retained existing password-only and operator sign-in. Removing these is a breaking follow-up, not merely a visual change.
- Check actual non-production admin and Android access; do not infer they work from a database reset. No production action is authorized by this proposal.

## 5. Application Log

Approved on 2026-12-07. The requester split the work: remove the public Web password entry and old recovery URLs first; defer operator bootstrap and API/client cutover. [ADR 0042](../adr/0042-operator-bootstrap-without-passwords.md) remains proposed for the deferred work.
