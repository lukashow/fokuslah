# CR-0034: Add an Account page to Web Settings

| Field | Value |
| --- | --- |
| Status | APPLIED |
| Requested by | Requester |
| Approved by | Requester, 2026-12-06 |
| Date | 2026-12-06 |
| Phase | P1 · M1-04 and M6-05 follow-up |
| Type | CHANGE_BEHAVIOR |
| Breaking for implemented code | No; additive profile data and compatible privacy links |

## 1. Request (verbatim)

> for CR033:
>
> 1.since we already have account binding together, add a account page at the setting here, so one more subsection
>
> 2. it contain info such as account login method binding information, user can also choose to bind login method we provide there. It also display information such as , display name, account age, pronouns
> 3. “隐私与数据” can migrate inside the account setting
> 4. the account setting can refer to the second picture for the ui and ux component, although the current account setting is small and different from the second picture, but it's a reference to improve design.

## 2. Interpretation

- Add a top-level **Account** item at `/settings/account` in the existing Web Settings sidebar. Move the former **Privacy & Data** sidebar entry inside Account as a named section, and keep the old localized `/settings/privacy` URL working as a compatibility redirect to that section. General stays separate.
- The **Profile** section shows an initials avatar, editable display name, optional editable pronouns, read-only email if shown, and the original Fokuslah! join date with a localized account age. The joined date is the account's creation date, not initial provider sign-in, profile edit date, or the user's biological age.
- The **Sign-in methods** section shows the app-approved methods the owner can use (Google, GitHub, email/password, including an existing legacy password), and offers **Connect** where supported. Move the entry point from Preferences; opening the page alone never starts sign-in or provider authorization. The isolated CR-0033 linking document still proves the original and the new method and returns to the Account section. No unlink, email change, automatic binding by email, or admin exception.
- The **Privacy & Data** section reuses export, deletion, and cancellation without changing any confirmation, retention, or access rules. Preserve old notification links and both legacy-password and Web re-auth returns. The public Privacy Policy is a different page and remains available.
- Use screenshot 1 for the existing shell and theme; use screenshot 2 only for its clear profile header, section hierarchy, and label/value rows. On small screens, stack labels above controls. Keep Fokuslah!'s components, icons, spacing, light/dark styles, focus treatment, and labels in en, ms, and zh-CN. Do not add avatar uploads, cover images, public profiles, social links, or unrelated reference fields.

## 3. Decisions

| # | Question | Decision | Decided by |
| --- | --- | --- | --- |
| 1 | What should account age mean? | Show localized **Member since** from the original local user creation date and a short relative age. Format using the user's current locale/timezone; no stored age, birthday, or new time service. | Requester approved |
| 2 | How should pronouns work? | Optional private plain text, trimmed, up to 50 Unicode code points, clearable to null; no suggested identity, no new onboarding requirement, no exposure in public profiles, search, analytics, provider metadata, or realtime payload values. Include the owner's saved value in their export and remove it with their account. | Requester approved |
| 3 | What should method status mean with missing data or flags off? | Only claim **Connected** from locally trusted provider enrollment or existing legacy-password state. For an unmanaged Firebase identity, show that existing methods need confirmation rather than claiming they are disconnected. Show loading and retryable errors distinctly. When linking is disabled, keep Account and Privacy & Data usable, with no provider calls or connect controls. Keep both production flags off. | Requester approved |

## 4. Impact Analysis

### 4.1 Documentation edits (in apply order)

| # | File & section | Edit | New/changed IDs |
| --- | --- | --- | --- |
| 1 | [Product scope](../product/scope.md), P1 account and sign-in | Add private Account settings; leave public profile scope unchanged. | — |
| 2 | [Domain model](../business/domain-model.md), User; [Permissions](../business/permissions.md), own profile; [User lifecycle](../business/user-lifecycle.md), export and purge | Add nullable self-supplied pronouns, reuse User.createdAt, record owner-only visibility, export inclusion and ordinary final purge. Retain existing role and lifecycle semantics. | No new lifecycle rule |
| 3 | [Users feature](../features/users.md), flows, profile API, Web UI, acceptance and tests | Replace the prior standalone settings entries with the consolidated page and a privacy compatibility URL. Expose own creation date and pronouns; permit clearing pronouns without changing display name or category. Define states, layout, localizations, accessibility and privacy compatibility tests. | Update FR-USR-01/02; propose FR-USR-14 and AC-USR-12 after checking final ID availability |
| 4 | [Auth feature](../features/auth.md), sign-in method discovery and acceptance | Move the owner-facing entry point and document status/return behavior. Keep the proof chain. Add an entry-point regression without replacing the rest of the provider matrix. | Update FR-AUTH-16 / AC-AUTH-13 |
| 5 | [ADR 0034](../adr/0034-owner-approved-web-sign-in-methods.md) and [Auth architecture](../architecture/auth.md), linking boundary | Document that Account is only the first-party UI entry point. No ADR change to identity verification, trust, provider routing, or feature flags. | Clarifying cross-reference only |
| 6 | [Database architecture](../architecture/database.md), User; [Frontend architecture](../architecture/frontend.md), settings routing | Document the additive private column, first-party Account route and compatibility redirects. | — |
| 7 | [Roadmap](../ROADMAP.md), M1-04 and M6-05; [Project State](../PROJECT_STATE.md); [Changelog](../CHANGELOG.md) | Record the follow-up and new acceptance, separately from the live provider rollout. | M1-04, M6-05 |

PRV-09 and the applicable data-ownership and retention rules require no relaxation. Keep notification URLs compatible rather than rewriting the notification catalog. No change to Terms, authorization strategy, privacy policy scope, ADR 0032/0033, deployment configuration, realtime event shape, or Android/extension behavior. Review localized public Privacy Policy copy as part of applying the CR and add a narrow disclosure of optional private pronouns if the existing profile-data wording does not already cover it.

### 4.2 Code & roadmap impact

| Area | Impact |
| --- | --- |
| Web | Add localized Account to the shared Settings rail and landing links. Use existing task-independent settings surfaces and initials avatar; reuse and relocate Privacy & Data controls and deletion re-auth returns. Preserve locale, old notification/bookmark links, pending deletion handling, and deep-link focus. Render provider statuses from first-party API data only; when linking is enabled, hand off to the existing isolated auth flow and refresh the status on return. |
| DB / API | Add nullable pronouns with a generated additive migration; existing rows remain null. Reuse the original account timestamp. Extend own GET/PATCH profile schemas and secure export projection as needed; keep current display-name/category and pending-name behavior. Use approved method status plus the existing legacy-password indicator, not raw provider identifiers or opinions based on email matching. Generate contracts and SDKs; no breaking route changes or new dependencies. |
| Work packages | Track as an M1-04/M6-05 P1 follow-up. Done when the consolidated Account UI and old privacy URLs work in Chromium and Firefox, in both themes and with en/ms/zh-CN; changing or clearing pronouns is owner-only and covered by export; sign-in linking and both deletion proof paths still work; and the first-party Account page makes no external requests. |
| Release | Live provider qualification, broader CR-0033 acceptance, and upgrade verification are independent gates. Do not enable flags, push, or deploy as part of drafting this CR. |

### 4.3 Risks & open points

- **Current spec conflict:** Users §3 and §8 list separate `/settings/profile` and `/settings/privacy` pages, and FR-USR-02 permits only display name and category updates. Update the spec before implementation. The current Web shell has no standalone profile page; reuse the profile contract, not an assumed UI component.
- **Identity status:** The current linking methods response reports app-approved methods and whether the account has legacy-password/Firebase identity; an empty trusted list is not proof that an unmanaged account never used a provider. Do not fetch upstream provider state to populate ordinary Settings or list credentials on a signed-out screen.
- **Deletion/export compatibility:** Test old privacy URLs, old notification links, pending deletion cancellation, Firebase-only re-auth, and legacy/linked-legacy password confirmation. Keep destructive controls distinct from ordinary profile edits and do not collect profile text in logs or analytics.

## 5. Application Log

| Commit | Summary |
| --- | --- |
| 9cc73fe3 | Applied the approved scope, private profile schema rules, and compatible routing requirements. |
| 0687c9fd / 08289069 / 2ec0ae7d | Generated additive migration 0020 and wired owner-only profile reads/writes and export. |
| c2aebb98 / 191eaaac | Implemented Account and the legacy privacy redirect. Chromium 159.0.8154.6 and Firefox 159.0 passed the flags-off Account smoke across en, ms and zh-CN, and the simulated GitHub link/return smoke in separate local fixtures. API e2e: 30/30; focused Web unit tests: 77/77. Live credentials and production flag settings were not touched. |
