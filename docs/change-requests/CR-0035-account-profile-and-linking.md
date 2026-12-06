# CR-0035: Refresh the Web Account profile and simplify sign-in linking

| Field | Value |
| ----------------------------- | ----------------------------------------------------------------------------------- |
| Status | APPLIED |
| Requested by | Requester |
| Approved by                   | Requester, 2026-12-06                                                               |
| Date | 2026-12-06 |
| Phase | P1 · Web Account follow-up to CR-0033 and CR-0034 |
| Type | CHANGE_BEHAVIOR |
| Breaking for implemented code | No; additive profile fields and endpoints, retained pronouns data and compatibility |

## 1. Request (verbatim)

> for all the clickable with underline in account setting, wrap them into a box to improve user visual.
>
> second pic: remove pronoun stuff , add a simple status bar like (online, offline, custom) can change and modify
>
> enable user to change their profile picture
>
> 1. for the sign in method: if i alr use a method to login, the sign in methods here should automatically show the using method already bind.
> 2. for the sign in method, i dont want extra page here for the picture 3, just one click binding like the normal sign up,

## 2. Interpretation

- Give Account's underlined actions visible bordered controls, including Connect, export download where available, and Confirm your sign-in. Preserve link vs button semantics, keyboard focus, loading states, and destructive-action distinctions. Keep the existing Fokuslah! theme and three locales.
- Replace the Pronouns row with **Status**: Online, Offline, Custom text, and Clear. Status is manual, private, and optional. It does not measure browser activity, alter realtime/device presence, or appear on public profiles. Keep display name and member-since.
- Add **Change photo** and **Remove photo** next to the initials avatar. Keep it owner-only in Web Account, with encrypted same-origin storage and the initials fallback. Never fetch remote avatar URLs, sync provider photos, or accept active image formats. No public avatars, Android or extension changes.
- If the owner signed in by Google, GitHub, or email/password, show the method already verified by the broker instead of placing every row in **Needs confirmation**. Persist the exact verified original method for a new account where the signed identity supports enrollment. For older accounts, admit only a safely verified original baseline under ADR 0034. Where enrollment remains ambiguous, show **Used to sign in** for the current server-verified method rather than falsely claiming an established link. Leave unproven methods unconfirmed; do not infer ownership from email equality or a browser hint.
- Make each **Connect [method]** control start the selected link directly. Remove the standalone method selector page from the normal path. When original proof is still fresh and bound to the active Web session, go straight to the chosen provider; otherwise present one re-authentication step in an Account-attached dialog or isolated auth popup. Preserve provider isolation and cancellation/retry. Email/password still needs password entry and validation. Return to the same Account section, update the row and restore focus. Keep old route/query entry points as compatible fallbacks where needed.

## 3. Decisions

| # | Question | Proposed decision | Decided by |
| --- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| 1   | How visible is status?                  | Private, manual and clearable; no default Online claim. Custom text is trimmed single-line plain text, max 60 Unicode code points. Stored status appears only to the owner and in their data export.                                                                                                                                                                                                                            | Requester approved |
| 2   | What happens to pronouns already saved? | Remove the Account editor now. Do not silently delete existing values or rewrite migration 0020; retain owner export and ordinary final purge. Any deprecation/removal of the API fields or one-time data purge is a separate explicit decision.                                                                                                                                                                                | Requester approved |
| 3   | How are profile photos uploaded?        | One owner-uploaded JPEG, PNG, or WebP up to 2 MiB; bounded decode with input dimension/pixel limits, resize and re-encode to a single 256 px square raster, discard originals and metadata, no SVG/animation/external URLs. Owner-authenticated read, replace, remove, export, and purge. Confirm the approved decoder/storage approach before implementation; a new dependency or storage architecture change requires an ADR. | Requester approved |
| 4   | Is linking truly one click?             | One click starts linking for a named method. Reuse only server-verified recent original proof from the same live Web session; expiry or missing proof prompts for re-authentication. The target provider still requires its own authorization. No trust based on the email address alone. Keep both release flags off.                                                                                                          | Requester approved |

## 4. Impact analysis

### 4.1 Documentation edits (in apply order)

| # | File & section | Edit | IDs |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| 1 | [Product scope](../product/scope.md), P1 Account | Add owner-only status and avatar; keep public/P4 profiles and presence out of scope. | — |
| 2 | [Glossary](../business/glossary.md); [Domain model](../business/domain-model.md), User/AuthSession/StoredObject; [Permissions](../business/permissions.md); [User lifecycle](../business/user-lifecycle.md), export/purge; [Feature rules](../business/feature-rules.md), data and limits | Define manual status separately from device presence; document avatar ownership, read/write limits and cleanup, current sign-in evidence and safe retention of old pronouns. | Add avatar/status limits and update data-export rules as needed |
| 3 | [Users feature](../features/users.md), scope, profile API, settings and acceptance; [Auth feature](../features/auth.md), methods and re-auth flows | Supersede the pronouns editor and initials-only/avatar prohibition, add file/status actions and no-remote-image behavior, and update trusted sign-in status and Connect entry. | Update FR-USR-01/02/14, AC-USR-12, FR-AUTH-16 and AC-AUTH-13; allocate new IDs if split |
| 4 | [ADR 0034](../adr/0034-owner-approved-web-sign-in-methods.md); [ADR 0014](../adr/0014-local-encrypted-file-storage.md) | Keep proven identity requirements; document what counts as fresh reusable session proof and an owner-scoped avatar purpose. Draft a new ADR if the implementation changes proof architecture or needs a new image dependency. | No auth exception requested |
| 5 | [Auth architecture](../architecture/auth.md), [API architecture](../architecture/api.md), [Database architecture](../architecture/database.md), [Storage architecture](../architecture/storage.md), [Frontend architecture](../architecture/frontend.md) | Specify the isolated provider document, authenticated upload/read/removal, file lifecycle, session attestation if needed, accessible dialog and focus return. | — |
| 6 | [Security & privacy](../standards/security.md); localized Privacy Policy copy if needed | Document raster validation and owned URLs without relaxing PRV-09. Uploaded avatars are intentional profile files, not monitoring frames. | Preserve PRV protections |
| 7 | [Roadmap](../ROADMAP.md), [Project State](../PROJECT_STATE.md), [Changelog](../CHANGELOG.md) | Record P1 follow-up, usability and release gates. | M1-04 / M6-05 follow-up |

### 4.2 Code and acceptance

- **UI:** Match the screenshot direction with outlined controls and Profile, Sign-in methods and Privacy & Data cards. Verify mobile layout, light/dark contrast, keyboard focus and en/ms/zh-CN parity.
- **Data/API:** Add status and private avatar metadata; do not drop or backfill pronouns. Reuse the authenticated profile and export paths, encrypted storage and truncation/validation rules. Regenerate OpenAPI/SDK for additive contracts. Verify owner isolation, invalid files (size and dimensions included), replacement/removal/purge, initials fallback, and no external image requests.
- **Auth:** Use server-verified current sign-in evidence only. Test newly created Google/GitHub/password accounts, same-account identity after connecting, legacy login, unknown older accounts, stale or revoked proof, cancellation, wrong provider identity, and flag-off. No provider SDK/network calls from the ordinary Settings document. Verify both Chromium and Firefox locally; live providers remain separate release gates.

## 5. Application log

| Commit | Summary |
| ------ | -------------------------------------------------------------------------- |
| 570aa16f, 2267ad14, fa81761e | Add migrations 0021–0022, private status, encrypted avatars and Web-session linking proof. |

### Integration migration numbering

Master retains `0019_habit_description`. The earlier auth-branch numbers in this log refer to disposable localhost runs. In the integration history, approved sign-in methods, pronouns, private profile/session proof, and the avatar storage purpose are regenerated as `0020`–`0023`, in that order. For upgrades, start from master’s applied migration history; do not reuse a disposable database that already applied the old numbering.

### Local verification (2026-12-06)

- Chromium 159.0.8154.6 and Firefox 159.0 passed the flags-off Account smoke: hidden pronouns, status save/clear, private photo upload/removal, localized Privacy & Data redirects, light/dark rendering and no third-party requests from the measured settings pages.
- Separate disposable demo-emulator fixtures passed the chosen GitHub linking handoff in both engines. The original legacy password and a subsequent GitHub login returned the same ADMIN ID. The active-session proof e2e also rejected stale proof.
- A fresh PostgreSQL migration and an upgrade from 0020→0022 passed. The upgrade preserved the old hash and pronouns and left status/avatar empty. Scoped API integration passed 30/30, API unit 391/391 and Web unit 413/413.
- Flags remain off; real provider approval and production rollout were not part of this local verification.
