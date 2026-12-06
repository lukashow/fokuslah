# CR-0036: Add a private Invisible account status

| Field                         | Value                                                      |
| ----------------------------- | ---------------------------------------------------------- |
| Status                        | PROPOSED                                                   |
| Requested by                  | Requester                                                  |
| Date                          | 2026-12-06                                                 |
| Phase                         | P1 · Web Account (M1-04, M6-05)                            |
| Type                          | CHANGE_BEHAVIOR                                            |
| Breaking for implemented code | No with coordinated Web/API rollout; additive status value |

## 1. Request (verbatim)

> pic2: add color beside to indicate status, like discord, offline, online, invisible. also add the status icon to the profile pictureright bottom.

## 2. Interpretation

- Add **Invisible** as an explicit saved choice, separate from **Offline** and **No status**. Retain Online and Custom status.
- Show a hollow neutral marker and translated text for Invisible in the owner's Account status picker and on the avatar. No status still clears the saved choice and removes the avatar badge.
- Keep all statuses manual and owner-only. Invisible does not change device/realtime presence, connection state, notifications, monitoring or public visibility.
- Use the existing profile update/read/export paths. The avatar pencil, colored badges for existing choices and linking progress are presentation changes within CR-0035, not gated on this proposal.

## 3. Decisions

| #   | Question                          | Proposed decision                                                                             | Decided by       |
| --- | --------------------------------- | --------------------------------------------------------------------------------------------- | ---------------- |
| 1   | What does Invisible control?      | A private display preference only. It has no effect on actual presence or anyone else's view. | Pending approval |
| 2   | Does Invisible replace No status? | No. Invisible is saved and exportable; No status remains null. Preserve all existing values.  | Pending approval |

## 4. Impact Analysis

### 4.1 Documentation edits

| #   | File & section                                                                                                              | Edit                                                                                                 | IDs                             |
| --- | --------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------- |
| 1   | [Glossary](../business/glossary.md), [Domain model](../business/domain-model.md), [Permissions](../business/permissions.md) | Describe Invisible as an owner-only manual profile status, not a presence mode.                      | —                               |
| 2   | [Users feature](../features/users.md), profile status and verification                                                      | Add Invisible to the choices, profile read/write and export, and verify that clear remains distinct. | FR-USR-02, FR-USR-15, AC-USR-12 |
| 3   | [Roadmap](../ROADMAP.md), [Project State](../PROJECT_STATE.md), [Changelog](../CHANGELOG.md)                                | Record this Web Account follow-up and its verification.                                              | M1-04, M6-05                    |

### 4.2 Code & roadmap impact

| Area                      | Impact                                                                                                                |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Schema, contracts and SDK | Add a new discriminant to the existing profile status schema and regenerate OpenAPI/SDK.                              |
| Database                  | Existing nullable JSONB field; no migration, backfill or data deletion expected.                                      |
| Web                       | Add the labeled option and badge to Account in en, ms and zh-CN. No Android, Extension, auth or presence changes.     |
| Verification              | Schema and API acceptance, owner-only read/export, clear behavior, keyboard picker, both themes and Chromium/Firefox. |

### 4.3 Risks & open points

- Consumers that exhaustively validate the status will need the additive contract update before Invisible is written. Account remains the only UI that renders the status.
- No dependencies or new ADR needed. No rollout or feature flag change is authorized by this draft.

## 5. Application Log

| Commit | Summary                                                        |
| ------ | -------------------------------------------------------------- |
| —      | Proposed only; current contract and stored statuses unchanged. |
