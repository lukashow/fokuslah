# CR-0036: Reuse recent Web sign-in proof for linking

| Field | Value |
| --- | --- |
| Status | APPROVED |
| Requested by | Requester |
| Date | 2026-12-06 |
| Phase | P1 (M1-04) |
| Type | CHANGE_BEHAVIOR |
| Breaking for implemented code | No intended break to existing auth clients; architecture approval pending |

## 1. Request (verbatim)

> Approved — reuse recent verified Google sign-in so Connect GitHub goes straight to GitHub. Only link if its verified email matches, and ask for Google again if proof is stale or missing. Test locally, don’t push or deploy.
>
> also for email and password too, i mean all the login method can reuse their existing recent sign in proof.

## 2. Interpretation

- From Account, selecting Google or GitHub opens that provider directly if the server can attest recent proof from the same active, owner-scoped Web session. Accept proof originating from Google, GitHub, Firebase email/password, or legacy password. Preserve the original re-authentication path when proof is stale or missing.
- Adding email/password still requires entering a new password for the verified account address; recent proof avoids an extra original sign-in prompt, not password entry or policy validation. Do not replace an existing password as part of linking.
- Require independent possession of the target identity and a verified matching email. Reject mismatches, missing or unverified addresses, and identities attached elsewhere. Keep the original methods, data, roles, and identity ownership unchanged on rejection.
- Keep the existing flag defaults, client compatibility, and no production rollout. A completed link returns to Account and updates the selected method.

## 3. Decisions

| Question | Decision | Decided by |
| --- | --- | --- |
| Which original methods qualify? | All supported Web sign-in methods, subject to equivalent freshness and ownership checks. | Requester approved |
| Does matching text alone count as proof? | No. Require a verified provider identity and matching verified email. | Requester approved |
| How is a provider attached without repeated upstream sign-in? | See proposed [ADR 0035](../adr/0035-web-linking-with-recent-session-proof.md); implementation pending architectural approval. | Proposed |

## 4. Impact Analysis

| Area | Planned change |
| --- | --- |
| Product scope | No phase or scope change; Web Account only. |
| Business permissions and rules | Document equivalent recent proof for all supported Web methods; retain the session and identity requirements. |
| Auth and Users features | Update FR-AUTH-16, AC-AUTH-13 and AC-USR-12 for direct target selection, re-authentication fallback and rejection behavior. |
| Architecture and security | Update auth architecture, auth boundary and provider configuration after ADR approval. Retain latest-account and session checks, CSRF protections, provider isolation and default-off linking. |
| API, schemas and clients | If an additive linking contract is needed, define it in schemas and regenerate contracts/SDKs. Preserve legacy recovery, Android, Extension, deletion and ordinary login. |
| Roadmap, Project State and Changelog | Record M1-04 work and verified rollout gates when implemented. |

### Local acceptance gates

- Exercise each supported original method, including legacy admin password: fresh proof goes directly to the selected target, and expired, missing, wrong-owner or revoked proof does not. Confirm the verified-match success case returns to the same account.
- Reject mismatched, unverified or absent target addresses, an identity owned elsewhere, concurrent linking and replay. Verify that rejection does not enable a new local sign-in method and that retry does not break the original login.
- Cover adding email/password, default-off flags, Google↔GitHub, preserved sessions and Chromium/Firefox. Use disposable local infrastructure; no push or deployment.
