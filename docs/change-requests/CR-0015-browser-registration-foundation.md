# CR-0015: Bring shared device registration forward for M7-02

| Field                         | Value                                    |
| ----------------------------- | ---------------------------------------- |
| Status                        | APPLIED                                  |
| Requested by                  | Project requester                        |
| Date                          | 2026-12-02                               |
| Phase                         | P1 — M7-02 and M8-02 delivery order only |
| Type                          | CLARIFICATION                            |
| Breaking for implemented code | No                                       |

## 1. Request (verbatim)

> option 2

Selected option: “Bring forward only the shared registration foundation: draft a small sequencing change for approval, then use it for browser registration. Leave Android, FCM and M7-03 separate.”

## 2. Interpretation

- **M7-02 first:** implement the existing `POST /devices` contract in the `devices` module, with one owner-scoped registration operation against the existing device table. The first caller is an authenticated Chrome or Firefox extension. Do not create a browser-only endpoint, table or second registry.
- The extension registration helper saves one installation ID in extension-local storage and reuses it on retry or restart. It calls the generated SDK after sign-in. This does not bring forward WXT setup, login UI, socket lifecycle, blocking rules, or an installable browser release from M7-03.
- **M8-02 later:** add Android registration to that same endpoint. M8-02 still owns FCM, presence and last-seen updates, device management and revocation, including the physical-phone check. Android registration is core P1 when delivered; the Android _enforcement_ flag does not control it.
- This is an exception to implementation order, **not** to milestone acceptance or release. Registration identifies a device; it does not mean a socket is online, a host is bound, SCREEN can start, or blocking rules have been acknowledged.

## 3. Decisions

| Question                 | Proposed decision                                                                                                                              | Basis                          |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| What moves?              | Only the shared registration foundation and its browser caller, in M7-02. Keep the existing WP and requirement IDs.                            | Requester's choice of option 2 |
| What stays disabled?     | Keep `FEATURE_BROWSER_ENFORCEMENT` and `FEATURE_ENFORCEMENT` off in shipped configuration. Exercise browser-on/Android-off only in tests.      | Existing platform boundary     |
| What does approval mean? | Permit isolated M7-02 work after applying this CR; do not accept outstanding M7-01 checks, waive the M3 + M8 or M4 + M7 gates, or start M7-03. | Narrow sequencing exception    |

## 4. Impact analysis

### 4.1 Documentation edits on approval, in apply order

| Order | File and section                                                                             | Change                                                                                                                                                                                                                                                                              |
| ----- | -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | [Roadmap](../ROADMAP.md), Phase Overview, M8 joint gate, M8-02 and M7-02 rows                | Annotate the P1 implementation-order exception without changing release order. Replace M8-02's “Builds the registry” and M7-02's “Uses the M8-02 registry” with the split above. Retain both joint acceptance gates, the M8-05 prerequisite, and M8-03's dependencies.              |
| 2     | [Project state](../PROJECT_STATE.md), current milestone, WP rows, Active Work and status log | Replace “builds the registry M7-02 uses” and “on the M8-02 registry.” Reconcile the stale M7-01 merge/stop note with master merge `dbb86c9` and this single-WP exception. Keep its inherited formatter, icon and Kotlin gates open. Do not mark M7-02 or M8-02 Done on CR approval. |
| 3     | [Changelog](../CHANGELOG.md), Unreleased                                                     | Record a delivery-order change, not a shipped registration API.                                                                                                                                                                                                                     |

The [pairing spec](../features/device-pairing.md) already defines both clients, the device limit, the API and both acceptance tests. No edits to product scope, business rules, FRs/ACs, privacy rules, architecture, ADRs or previous CRs are needed. Update this CR's status and index through the normal apply workflow.

### 4.2 Code and roadmap impact

| Work                                             | Done when                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M7-02 — shared foundation + browser registration | One schema/DTO, owner-scoped service/repository, generated OpenAPI/SDK and a browser caller using a stable local installation ID. With the browser flag enabled in an isolated test, **AC-DEV-10**: two authenticated registrations for the same owner and installation return `201` and the same device ID, with one DB row; verify concurrent retries too. Check Chrome and Firefox inputs, owner isolation, the ten-active-device limit (FR-DEV-08) across concurrent registrations, and no second slot taken by a retry at the limit. |
| M8-02 — completes the registry                   | Reuse the same registration operation for FR-DEV-04. Deliver FR-DEV-06/07 presence and revocation; **AC-DEV-06** still requires disconnection within two seconds and refresh-token rejection. Verify FCM data delivery on a physical phone. No credit for these checks from a passing browser registration test.                                                                                                                                                                                                                          |
| Implemented WPs, API and DB                      | M0-04 already supplies the unique `(userId, installationId)` key. M7-01 reads a bound device for acknowledgments; it does not register it. At `dbb86c9` the API has no device-registration route. The addition is nonbreaking; no new table, dependency or ADR is proposed.                                                                                                                                                                                                                                                               |

### 4.3 Risks and boundaries

- Verify the signed client type, owner and current auth session on the server; a platform field or installation ID is not a credential. Return only the caller's device. Do not let retries overwrite a different device type or another owner's session binding. Cover browser-flag-off, Android, web and camera-companion callers with negative tests.
- List, rename, revoke, presence broadcasts and FCM are **not** prerequisites for AC-DEV-10 and are not pulled into M7-02. Their absence means the early increment is not ready for release. No changes to enforcement flags, SCREEN behavior or device-management UI.

## 5. Application log

Approved and applied on 2026-12-02. Documentation only; no endpoint, client, schema, dependency or flag changed.

| Commit    | Applied change                                                           |
| --------- | ------------------------------------------------------------------------ |
| `b8aa298` | Recorded requester approval.                                             |
| `7787115` | Updated delivery order and acceptance criteria ownership in the roadmap. |
| `8a3ef9c` | Reconciled WP status, the M7-01 merge and outstanding gates.             |
| `8ddf0de` | Recorded the sequencing change under Unreleased.                         |

`pnpm docs:check`: passed after each change (168 files; zero errors or warnings). No requirement or acceptance criterion was added, removed or renumbered.
