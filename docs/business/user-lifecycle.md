# User Lifecycle

> **Authority:** Account states, transitions, onboarding progression, and deletion. Related: [`permissions.md`](./permissions.md) (status gates), [`features/auth.md`](../features/auth.md), [`features/users.md`](../features/users.md).

## 1. Account Status State Machine

```text
             register
                │
                ▼
   ┌──────────────────────────┐   verify email    ┌────────┐
   │   PENDING_VERIFICATION   │ ────────────────▶ │ ACTIVE │◀──────────────┐
   └──────────────────────────┘                   └────────┘               │
                │ 7 days unverified                    │ request deletion   │ cancel deletion
                ▼                                      ▼                    │ (within 30 days)
           hard delete                        ┌──────────────────┐         │
                                              │ PENDING_DELETION │ ────────┘
                                              └──────────────────┘
                                                       │ 30 days elapsed
                                                       ▼
                                                  hard delete
```

| ID    | Transition                        | Trigger                                         | Effects                                                                                                                                                                                                                                            |
| ----- | --------------------------------- | ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| UL-01 | → `PENDING_VERIFICATION`          | `POST /auth/register`                           | Create `User` + `UserPreferences` in one transaction; record `termsVersion`/`termsAcceptedAt`; send verification email; issue tokens (gated per `permissions.md` §2).                                                                              |
| UL-02 | `PENDING_VERIFICATION` → `ACTIVE` | Valid verification token                        | Set `emailVerifiedAt`; return fresh tokens (claims change); audit `AUTH_EMAIL_VERIFIED`.                                                                                                                                                           |
| UL-03 | `PENDING_VERIFICATION` → deleted  | System job: unverified for 7 days               | Hard delete (no grace).                                                                                                                                                                                                                            |
| UL-04 | `ACTIVE` → `PENDING_DELETION`     | `POST /users/me/deletion` with current password | Set `deletionRequestedAt`; end active focus session (`ACCOUNT_DELETED`); revoke all auth sessions **except the current one**; revoke devices; close room participations; remove from leaderboards; send `ACCOUNT_DELETION_SCHEDULED` email; audit. |
| UL-05 | `PENDING_DELETION` → `ACTIVE`     | `DELETE /users/me/deletion`                     | Clear `deletionRequestedAt`; send confirmation email; audit.                                                                                                                                                                                       |
| UL-06 | `PENDING_DELETION` → deleted      | System job: `deletionRequestedAt + 30 days`     | Hard delete (see §3).                                                                                                                                                                                                                              |

There is no admin suspension or ban state in Phases 1–5.

CR-0033: Adding a verified sign-in method is not registration or a lifecycle transition. Keep the existing user, role, Terms acceptance, onboarding status and original credential. Block link mutations during pending verification or deletion.

## 2. Onboarding Progression

CR-0046 retires the password registration path in UL-01; the row records historical behavior. Existing pending accounts can still verify. A shared sign-in token never provisions a user or changes lifecycle state.

CR-0025: the broker creates ACTIVE Web users only from an explicitly approved signup with a verified Firebase identity and current Terms. Do not link by email. UL-04 accepts an expiring, one-use session-bound Firebase confirmation for accounts without a local password. UL-05 cancellation remains limited to the grace period. UL-06 retains the pending row and retries until Firebase deletion or confirmed absence before deleting local data. When enabled, CR-0026 allows the matched verified GitHub primary email described in FR-AUTH-15; signup and deletion authorization are unchanged. CR-0029's pending browser verification is not a Fokuslah! account or session; it does not change activation or Terms requirements.

Onboarding is a guided flow for `ACTIVE` users with `onboardingCompletedAt = null`. The web app redirects such users to `/[locale]/onboarding` after login (except when the target route is settings or logout).

CR-0031: a temporary provider identity may exist before the user accepts Fokuslah! Terms. It is not an app account and does not grant a session. For new Firebase Web users, verify that identity, then collect the display name and current Terms together before app account creation. Existing CR-0030 accounts with `displayNameRequired` still resume the first-party name step until the profile endpoint clears the marker. This is not a new shared `OnboardingStep` value; legacy accounts keep their progression.

| Step (`OnboardingStep`)                  | Content                                                                                                                                                                                                                                                                                                                                                      | Required                                                      | Persisted to                                                         |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- | ---------------------------------------------------------------------------------- |
| 1. Welcome / Category (`CATEGORY`)       | Select Student / Professional / Worker / Other and, optionally, one or more aims (exam prep, deep work, habit building, project delivery, beating procrastination).                                                                                                                                                                                          | Category yes; aims optional                                   | `users.userCategory`, `users.focusAims`                              |
| 2. Daily goal (`GOALS`)                  | 15–360 minute slider in 15-minute steps (default 90); weekly and monthly targets are derived (×7, ×30) unless the user customises them.                                                                                                                                                                                                                      | Daily required                                                | `productivity_goals`                                                 |
| 3. Focus schedule (`WEEK`) | Show exact saved focus windows. The optional editor can replace them with day × window selections; continuing without edits preserves existing windows. The on-device Q&A makes no browser network request. | Optional, skippable (BR-CAL-02) | `availability_windows` only when intentionally replaced or a new schedule is saved |
| 4. Ecosystem (`PERMISSIONS` checkpoint)  | Offer the Android APK (QR / GitHub release link) and the browser extensions: Chrome Web Store link and a Firefox listing marked pending review. A live indicator counts installed devices. Continue unlocks only after any companion is installed; otherwise the user skips.                                                                                 | Optional, skippable                                           | — (progression only)                                                 |
| 5. Privacy review (`PAIRING` checkpoint) | Explain data use and user controls, with links to Terms and Privacy Policy. Signup remains the authoritative recorded Terms acceptance. The screen requires an explicit agreement checkbox; accepting it records `CAMERA_MONITORING` and `SCREEN_MONITORING` for the current disclosure version. Browser enrichment remains a separate opt-in. | Agreement checkbox | `user_preferences.monitoringConsentAt`, `screenConsentAt` (+ versions) |
| 6. Launch (`FIRST_SESSION`)              | Summary of rank, focus windows and daily target. "Start interactive guide" opts into the per-tab tours: the dashboard walks through its four key areas, and each other tab (except Settings) introduces itself on its first visit. "Jump straight to home" opens the dashboard without tours.                                                                | —                                                             | Sets `onboardingCompletedAt`; clears `onboardingStep`                |

Users may leave onboarding at any step; the next login resumes at the first incomplete step. Completed steps can be revisited in Settings. Settings → Preferences → Reset onboarding restarts the flow at step 1 by clearing the completion marker, resume pointer, category and aims; goals, consents, calendar availability and devices are kept.

## 3. Hard Deletion

Performed by the `account-purge` job in one transaction per user, followed by file deletion:

1. Delete all owned rows (cascade from `users`), including focus sessions, events, distraction events, screen checks, calibration profiles, tasks, calendar, habits, hydration, notifications, push subscriptions, devices, enforcement data, availability windows, fixed/flexible blocks and placements, task blocks, large tasks and documents, AI jobs/usage, room participations, achievements, streaks, exports, auth sessions, tokens.
2. Set `audit_logs.userId = null` for that user's rows (logs retained without identity).
3. Hard-delete the user's `stored_objects` files from disk; failures are retried by the job and logged without PII.
4. Rooms hosted by the user: transfer host (BR-SOC-08) or close.
5. Leaderboard snapshots: removed on next recompute (user excluded immediately by eligibility).

## 4. Inactivity

No automatic deactivation for inactivity. `lastActiveAt` is maintained for analytics only. (A re-engagement notification is **out of scope** for Phases 1–5.)

## 5. Data Export

CR-0034: Include the owner's optional pronouns in their account export. Final account purge removes the value with the User row. CR-0035 also exports private status and the current normalized avatar if present. Avatar replacement/removal cleans up the prior file; final purge removes owned avatar storage.

`POST /users/me/exports` queues a `data-export` job producing an encrypted JSON file (`StoredObject` purpose `DATA_EXPORT`). Rules: BR-DATA-04. Exports are deleted on expiry and on hard deletion.

On revocation, stop the affected monitoring/enrichment immediately, discard transient state and withhold pending results. Disclose the configured provider as recipient and the limits of browser sensitive-page detection. Declining enrichment leaves base SCREEN available; eligible local blocking does not require enrichment.
