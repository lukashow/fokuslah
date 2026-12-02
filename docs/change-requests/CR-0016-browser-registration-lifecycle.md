# CR-0016: Preserve a browser installation's live binding and revocation

| Field                         | Value                                          |
| ----------------------------- | ---------------------------------------------- |
| Status                        | APPLIED                                        |
| Requested by                  | Project requester, during M7-02 implementation |
| Date                          | 2026-12-02                                     |
| Phase                         | P1 — browser registration only                 |
| Type                          | CLARIFICATION                                  |
| Breaking for implemented code | No                                             |

## 1. Request (verbatim)

> Only after the previous session expires or is signed out. Until then, return a conflict and keep the original binding (recommended).
>
> Keep the device revoked. An ordinary registration retry must not undo removal (recommended).

## 2. Interpretation

FR-DEV-05 already makes browser registration idempotent per owner and installation. These decisions specify what happens when the login changes or when the user has removed the device. An installation ID is not a credential.

## 3. Decisions

- A second live same-owner login cannot displace the original live binding: return `409 CONFLICT`, leave the record unchanged. After the old session expires or signs out, a live same-owner extension login may take over the same non-revoked record and device ID without using another slot.
- Registration is not a recovery operation. A removed browser device stays revoked, even when the same owner signs in again; return `404 DEVICE_NOT_FOUND` without modifying it.

Both choices were explicitly selected by the requester on 2026-12-02. There is no change to how authentication tokens are issued or revoked.

## 4. Impact

- [Device pairing](../features/device-pairing.md), FR-DEV-05, API table and tests: document the responses and verify the stored binding before and after a rejected retry, after expiration/sign-out, and after explicit device removal.
- No new IDs, error codes, migration, dependency, ADR or WP. The ten-active-device limit and AC-DEV-10 are unchanged. Android reactivation (FR-DEV-04), presence and the device removal endpoint stay with M8-02. M7-03 login UI and startup wiring are not included.

## 5. Application log

The requester selected both decisions on 2026-12-02. Approval recorded in `48dc4fe`; applied to the pairing spec and API errors in `a9f1d14` and the Unreleased changelog in `e377b58`. The M7-02 HTTP suite verifies the responses and unchanged or transferred bindings against PostgreSQL. `pnpm docs:check` passed after each documentation change.
