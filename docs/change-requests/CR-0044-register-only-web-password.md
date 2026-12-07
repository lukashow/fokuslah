# CR-0044: Keep the password field on Web Register only

| Field | Value |
| --- | --- |
| Status | APPLIED |
| Requested by | Stuck Queue Valley |
| Date | 2026-12-07 |
| Phase | P1 (M1-04) |
| Type | CHANGE_BEHAVIOR |
| Breaking for implemented code | Removes an opt-in Web UI action only; no API, data or credential change |

## 1. Request (verbatim)

> for sign in, dont need "use a passowrd", only register need

## 2. Interpretation

- On the CR-0042 email-first localized Web Login, show the email field and Google/GitHub entry points. Remove **Use a password** and its mode switch; do not reveal an existing-password form on that surface. Keep dedicated password recovery unchanged.
- Localized Web Register keeps both email and password for new registrations. Preserve the existing verification and neutral inbox behavior for already registered addresses. It is not a password sign-in page.
- Among Login and Register, Register is the only proposed entry point for first-password setup. If the CR-0043 hosted gate is eventually satisfied, an eligible existing account follows an email link and enters its first password only on the first-party confirmation page. Discard the Register draft password for this flow. Do not change any existing password.
- Scope does not change Google/GitHub signing in or linking, the flag-off legacy Login form, Settings linking, extension, Android, or credential reset. It does not authorize hosted password setup or any rollout.

## 3. Decisions

| # | Question | Decision |
| --- | --- | --- |
| 1 | What changes on email-first Login? | Remove its optional direct password sign-in entirely, even for users with a linked password; those users retain email-link and linked social sign-in. Legacy flag-off routes are unchanged. |
| 2 | Where are password inputs still valid? | Register, the first-party password setup/reset actions when eligible, and existing Settings and legacy flows. Do not add a setup action to Login. |
| 3 | What changes in authentication or deployment? | Nothing. Remove the Web option and its unused build flag only after approval. Keep the hosted first-password guard and rollout gates in place. |

## 4. Impact analysis

### 4.1 Documentation edits after approval

| Order | Files | Change |
| --- | --- | --- |
| 1 | `docs/features/auth.md` | Clarify the email-first Login and Register split. Preserve existing IDs and update applicable expectations under FR-AUTH-18 and AC-AUTH-15. |
| 2 | Follow-up ADR to [ADR 0038](../adr/0038-hosted-first-password-only.md) | Supersede only the Login UI and independent option rollout portions of decisions 1 and 5. The provider-level no-overwrite rule and exclusions stay in force. |
| 3 | `docs/architecture/auth.md`, `docs/architecture/deployment.md` | Remove the earlier optional Login switch and its Web configuration instructions. |
| 4 | `docs/ROADMAP.md`, `docs/PROJECT_STATE.md`, `docs/CHANGELOG.md` | Record the revised M1-04 scope and its verification after implementation. |

### 4.2 Code and verification

- Remove the now-unused Web-only switch, configuration, and copy. No API or database change, new dependency, or hosted password enablement.
- Test in Chromium and Firefox: email-first Login has no password field or switch; both provider buttons and email sign-in still work; Register retains its password input and verification; the legacy flag-off form is unchanged. Confirm hosted setup still rejects requests before any credential write.
- This changes [CR-0043](./CR-0043-production-mailbox-password-setup.md) only where it proposed **Use a password** and **Set up a password** on Login. It does not complete hosted Register setup.

## 5. Application log

- Approved and applied locally on 2026-12-07; ADR 0039 records the narrowed scope.
- Chromium and Firefox on the local test setup confirmed email and both provider buttons on Login with no password field or switch, and password entry on Register. Web unit tests cover email-link submission and flag-off Login.
- Social-provider credentials, linking and mail delivery were not requalified by this UI check. No hosted setup, push or deployment.
- Web implementation: 2ab9fd01. Docs check: 215 files, zero errors and warnings.
