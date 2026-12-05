# Feature: Users, Preferences, Goals & Onboarding

| Phase | Domain keys | Depends on | Rules                                                                                                                         |
| ----- | ----------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------- |
| P1    | `users`     | auth       | BR-GOAL-_, BR-DATA-_, [user-lifecycle.md](../business/user-lifecycle.md), [notifications.md](../business/notifications.md) §4 |

## 1. Purpose

Manage the signed-in user's profile, application preferences (theme, language, timezone, notifications, focus and monitoring defaults, ambience), productivity goals, onboarding progress, privacy consents, account deletion, and data export.

## 2. Scope

**In:** `GET/PATCH /users/me`, preferences, goals (daily/weekly/monthly), onboarding steps, consents, change password, account deletion (request/cancel), data export.
**Out:** avatar uploads (avatars are generated from initials), public profiles (P4 uses `publicDisplayName` only), admin user management.

## 3. User Flows

1. **Onboarding** (see [user-lifecycle.md §2](../business/user-lifecycle.md#2-onboarding-progression)): category → goals → your week (calendar setup, reuses the `/calendar/setup` components) → permissions → pairing → first session.
2. **Settings** pages: Profile, Preferences (theme, language, timezone, week start), Goals, Notifications, Focus defaults, Monitoring (consents + defaults + calibration profiles link), Ambience, Privacy & Data (export, deletion), Security (password, sessions). Habit and water reminders live on `/habits`.
3. **Change language** → UI switches immediately (route locale changes to `/{newLocale}/…`), preference saved.

## 4. Functional Requirements

| ID        | Requirement                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| FR-USR-01 | `GET /users/me` returns `MeSchema` (no password hash, no internal fields).                                                                                                                                                                                                                                                                                                                                                                                               |
| FR-USR-02 | `PATCH /users/me` updates `displayName` and `userCategory` only. Email change is out of scope.                                                                                                                                                                                                                                                                                                                                                                           |
| FR-USR-03 | Preferences are read/updated as one document (`UserPreferencesSchema`); `PATCH` accepts a deep-partial object; server validates and merges; unknown keys rejected.                                                                                                                                                                                                                                                                                                       |
| FR-USR-04 | `timezone` must be a valid IANA zone (validated with `Intl.supportedValuesOf('timeZone')`); `locale ∈ {en, ms, zh-CN}`.                                                                                                                                                                                                                                                                                                                                                  |
| FR-USR-05 | Changing `timezone` does not re-attribute past sessions (BR-GEN-04).                                                                                                                                                                                                                                                                                                                                                                                                     |
| FR-USR-06 | Goals: `GET /users/me/goals` returns all three periods (null target if unset); `PUT /users/me/goals` replaces all three (`null` deletes). Ranges per domain-model §2.3. Triggers BR-GOAL-05 and BR-GOAL-06.                                                                                                                                                                                                                                                              |
| FR-USR-07 | Onboarding: `PATCH /users/me/onboarding` with `{ step, data }` where `step ∈ OnboardingStep = CATEGORY, GOALS, WEEK, PERMISSIONS, PAIRING, FIRST_SESSION` persists step data (the `WEEK` step only records completion/skip; its data is saved through the calendar endpoints); `step = FIRST_SESSION` sets `onboardingCompletedAt`. `MeSchema.onboarding` exposes `{ completed, nextStep }`.                                                                             |
| FR-USR-08 | Consents: `POST /users/me/consents` with a `type` of `CAMERA_MONITORING`, `SCREEN_MONITORING` or `BROWSER_ENRICHMENT` sets the timestamp; `DELETE /users/me/consents/:type` clears it. Clearing camera consent does not delete calibration profiles. Record disclosure version per consent type (`consentVersion`); old SCREEN consent does not grant enrichment. Revoking SCREEN stops all sampling/enrichment; revoking enrichment alone leaves base SCREEN available. |
| FR-USR-09 | Change password requires `currentPassword`; revokes all other auth sessions; sends `PASSWORD_CHANGED`. Wrong current password → `401 AUTH_INVALID_CREDENTIALS`.                                                                                                                                                                                                                                                                                                          |
| FR-USR-10 | Account deletion request requires `password`; transitions per UL-04; cancel per UL-05. For Firebase-only accounts (CR-0025), require an expiring one-use confirmation of the linked UID issued for the current Web session after recent sign-in.                                                                                                                                                                                                                         |
| FR-USR-11 | Data export per BR-DATA-04; download endpoint streams the decrypted JSON with `Content-Disposition: attachment; filename="fokuslah-export-{date}.json"`.                                                                                                                                                                                                                                                                                                                 |
| FR-USR-12 | `lastActiveAt` updated at most hourly by an interceptor; never exposed to other users.                                                                                                                                                                                                                                                                                                                                                                                   |
| FR-USR-13 | Onboarding reset: `DELETE /users/me/onboarding` clears `onboardingCompletedAt` and `userCategory`, so `MeSchema.onboarding` reports `{ completed: false, nextStep: 'CATEGORY' }`. Goals, consents, calendar availability and paired devices are kept. The web Settings → Preferences page offers this behind a confirmation dialog that reloads into `/onboarding`.                                                                                                      |

When enabled, CR-0026 permits the same GitHub email proof as FR-AUTH-15 for Firebase deletion reauthentication. The linked UID, recent sign-in, and single-use session binding required by FR-USR-10 still apply. Confirm that the owning Web session is unexpired and unrevoked when issuing and consuming the proof.

## 5. Data

`User`, `UserPreferences`, `ProductivityGoal`, `GoalAchievement`, `DataExport`, `StoredObject` — [domain-model.md §2](../business/domain-model.md#2-identity--account-phase-1).

## 6. API

| Method & path                        | Request                                                            | Response                      | Errors                                             |
| ------------------------------------ | ------------------------------------------------------------------ | ----------------------------- | -------------------------------------------------- |
| `GET /users/me`                      | —                                                                  | `MeSchema`                    | —                                                  |
| `PATCH /users/me`                    | `UpdateMeSchema`                                                   | `MeSchema`                    | `VALIDATION_FAILED`                                |
| `GET /users/me/preferences`          | —                                                                  | `UserPreferencesSchema`       | —                                                  |
| `PATCH /users/me/preferences`        | `UpdateUserPreferencesSchema`                                      | `UserPreferencesSchema`       | `VALIDATION_FAILED`, `USER_PUBLIC_NAME_TAKEN` (P4) |
| `GET /users/me/goals`                | —                                                                  | `GoalsSchema`                 | —                                                  |
| `PUT /users/me/goals`                | `UpdateGoalsSchema`                                                | `GoalsSchema`                 | `VALIDATION_FAILED`                                |
| `PATCH /users/me/onboarding`         | `OnboardingStepSchema`                                             | `MeSchema`                    | `VALIDATION_FAILED`                                |
| `DELETE /users/me/onboarding`        | —                                                                  | `MeSchema`                    | —                                                  |
| `POST /users/me/consents`            | `ConsentSchema`                                                    | `204`                         | —                                                  |
| `DELETE /users/me/consents/:type`    | —                                                                  | `204`                         | —                                                  |
| `POST /users/me/password`            | `ChangePasswordSchema`                                             | `204`                         | `AUTH_INVALID_CREDENTIALS`                         |
| `POST /users/me/deletion/firebase`   | One-use confirmation issued after linked Firebase reauthentication | `202 MeSchema`                | `AUTH_INVALID_CREDENTIALS`                         |
| `POST /users/me/deletion`            | `RequestDeletionSchema` `{ password }`                             | `202 MeSchema`                | `AUTH_INVALID_CREDENTIALS`                         |
| `DELETE /users/me/deletion`          | —                                                                  | `200 MeSchema`                | `ACCOUNT_NOT_PENDING_DELETION`                     |
| `POST /users/me/exports`             | —                                                                  | `202 DataExportSchema`        | `EXPORT_LIMIT_REACHED`                             |
| `GET /users/me/exports`              | —                                                                  | `DataExportSchema[]`          | —                                                  |
| `GET /users/me/exports/:id/download` | —                                                                  | `200 application/json` stream | `EXPORT_NOT_FOUND`, `EXPORT_EXPIRED`               |

## 7. Realtime Events

`user:updated` (to the user's room) after any change to profile, preferences, or goals, so other open clients refresh. Payload: `{ changed: ('profile'|'preferences'|'goals')[] }`.

## 8. UI

| Route                     | Notes                                                                                                                                                                                                                |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/onboarding`             | Stepper with 5 steps; back/next; skip on optional steps; progress saved per step.                                                                                                                                    |
| `/settings/profile`       | Display name, category, account email (read-only).                                                                                                                                                                   |
| `/settings/preferences`   | Theme (applies instantly), language, timezone (searchable select), week start, Reset onboarding (confirmation dialog → reloads into the wizard at step 1).                                                           |
| `/settings/goals`         | Three numeric inputs in hours+minutes; shows current progress.                                                                                                                                                       |
| `/settings/notifications` | Per-type channel toggles (critical types shown disabled+checked), sound preview, volume slider, "Enable browser notifications" button.                                                                               |
| `/settings/focus`         | Default preset or custom timer config, auto-start toggles.                                                                                                                                                           |
| `/settings/planning`      | Scheduler preferences: max planned minutes per day, preferred block length, minimum gap (`UserPreferences.planning`). Link to `/calendar/setup`.                                                                     |
| `/settings/monitoring`    | Consents with disclosure text, default components, grace, auto-pause, hand-idle threshold, screen heartbeat, separate browser-enrichment disclosure and nudge preference, alert types; link to calibration profiles. |
| `/settings/ambience`      | See productivity-tools.                                                                                                                                                                                              |
| `/habits`                 | Habit tracker and water reminders; replaces the former hydration settings (see productivity-tools).                                                                                                                  |
| `/settings/privacy`       | Export (request, list, download), delete account (password confirm dialog, explains 30-day grace).                                                                                                                   |
| `/settings/security`      | Change password, active sessions (auth feature).                                                                                                                                                                     |

Pending-deletion users see a full-screen banner with "Cancel deletion" on every page.

## 9. Platform Notes

- Extension: reads `locale` and `theme` from `GET /users/me/preferences` on login.
- Android P5: Settings screens mirror web settings except screen-monitoring options.

## 10. Acceptance Criteria

| ID        | Criterion                                                                                                                                                                                        |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| AC-USR-01 | `PATCH /users/me/preferences` with `{ "theme": "DARK" }` changes only theme; other values unchanged.                                                                                             |
| AC-USR-02 | Invalid timezone `"Mars/Base"` → 400 `VALIDATION_FAILED`.                                                                                                                                        |
| AC-USR-03 | Setting a DAILY target lower than today's progress immediately creates a `GoalAchievement` and a `GOAL_ACHIEVED` notification (once).                                                            |
| AC-USR-04 | Deleting the DAILY goal disables Daily Accountability (browser and Android) in the same transaction.                                                                                             |
| AC-USR-05 | Onboarding resumes at the first incomplete step after re-login.                                                                                                                                  |
| AC-USR-06 | Deletion request with the correct password sets `PENDING_DELETION`, ends the active session, revokes other auth sessions; all non-allowed endpoints return 403 `ACCOUNT_PENDING_DELETION`.       |
| AC-USR-07 | Cancel deletion restores `ACTIVE`.                                                                                                                                                               |
| AC-USR-08 | Export contains every owned entity type and no password hash or token hashes; a second export on the same local day → 429 `EXPORT_LIMIT_REACHED`.                                                |
| AC-USR-09 | Changing preferences in one tab updates another open tab within 2 s (via `user:updated`).                                                                                                        |
| AC-USR-10 | `DELETE /users/me/onboarding` after onboarding completion returns `{ userCategory: null, onboarding: { completed: false, nextStep: 'CATEGORY' } }` and keeps goals, consents and paired devices. |

## 11. Test Requirements

Unit: preferences merge + schema defaults; goal validation. API e2e: AC-USR-01…08, AC-USR-10. Playwright: onboarding happy path; language switch persists across reload; settings reset restarts the wizard.
