# Permissions & Authorization

> **Authority:** Defines who may do what. Enforcement mechanics (guards, decorators) are in [`docs/standards/backend.md`](../standards/backend.md) and [`docs/architecture/auth.md`](../architecture/auth.md).
>
> Fokuslah! has **no teams, workspaces, or tenant RBAC**. Authorization = **system role** + **resource ownership** + (Phase 4) **room role**.

---

## 1. Principals

| Principal        | How identified                                                                                                                                                                                                                                                                                                                                                             | Notes                                                                                                                                          |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Anonymous        | No/invalid access token                                                                                                                                                                                                                                                                                                                                                    | Only public endpoints.                                                                                                                         |
| User             | Access token, `role = USER`                                                                                                                                                                                                                                                                                                                                                | Default for all registrations.                                                                                                                 |
| Admin            | Access token, `role = ADMIN`                                                                                                                                                                                                                                                                                                                                               | Seeded only (`ADMIN_EMAIL`/`ADMIN_PASSWORD` env at `pnpm db:seed`). Never assignable via API. Admins are also normal users for their own data. |
| Camera Companion | Access token with `clientType = CAMERA_COMPANION`, issued to the user's Android device when it accepts a Companion Offer (BR-PAIR-06); its bound session is resolved from its `auth_sessions` row (the `focusSessionId` claim is present only if the offer was made for an already active session); an unbound companion is identified by its auth session (`companionId`) | Restricted principal (BR-PAIR-03).                                                                                                             |
| System           | Background jobs                                                                                                                                                                                                                                                                                                                                                            | Bypass ownership; must still log via audit where listed.                                                                                       |

Role values live in `packages/shared/src/constants/roles.ts`: `USER`, `ADMIN`. The legacy `OWNER/ADMIN/MEMBER/GUEST` roles and `team:*`/`project:*` permission strings are **removed**.

## 2. Account Status Gates

Applied by a global guard **before** ownership checks.

| Status                 | Allowed                                                                                                                                                                                                                                                                    | Denied response                |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| `PENDING_VERIFICATION` | `POST /auth/register`, `/auth/login`, `/auth/refresh`, `/auth/verify-email`, `/auth/resend-verification`, `/auth/forgot-password`, `/auth/reset-password`, `/auth/logout`, `/auth/logout-all`; `GET /users/me`; `PATCH /users/me/preferences` (locale/theme/timezone only) | `403 AUTH_EMAIL_NOT_VERIFIED`  |
| `ACTIVE`               | Everything per role/ownership                                                                                                                                                                                                                                              | —                              |
| `PENDING_DELETION`     | `POST /auth/register`, `/auth/login`, `/auth/refresh`, `/auth/verify-email`, `/auth/forgot-password`, `/auth/reset-password`, `/auth/logout`, `/auth/logout-all`; `GET /users/me`; `DELETE /users/me/deletion` (cancel); `GET /users/me/exports*`                          | `403 ACCOUNT_PENDING_DELETION` |

Endpoints opt out of the verification gate with `@AllowUnverified()` and out of the deletion gate with `@AllowPendingDeletion()`. Default is **deny**.

Public auth routes are listed above for completeness; any listed `/auth/register` path is retired under CR-0046 and returns 404 independently of account status. Shared-token sign-in requires an ACTIVE account, and token generation or regeneration requires recent approved proof on an active owner Web session. `GET /auth/sessions` and `DELETE /auth/sessions/:id` are session administration, not sign-in or recovery: they require `ACTIVE` and are the endpoint pair that exercises the verification gate end to end. Signing out is never gated — a blocked logout would leave the client holding a live refresh cookie.

CR-0033: Only the owner of an active Web account may add a sign-in method after proving the original sign-in and the new identity. The session must still be active at completion. This rule also applies to administrators; ADMIN grants no exception or role change.

## 3. Ownership Rule (applies to every owned entity)

1. Every query for an owned entity MUST filter by `userId = currentUser.id` **in the repository query itself** (not after fetching).
2. A resource that exists but belongs to someone else is reported as **`404 <ENTITY>_NOT_FOUND`**, never `403`, to avoid leaking existence.
3. Foreign keys supplied in request bodies (e.g. `taskIds`, `taskBlockId`, `calibrationProfileId`, `largeTaskId`) MUST be verified to belong to the current user before use.
4. Admins do **not** bypass ownership for other users' data. There is no admin access to user sessions, monitoring data, tasks, or documents.

## 4. Capability Matrix

Legend: ✅ allowed · 🔒 owner only · ❌ denied · 🅰 admin only

| Capability                                                                                    | Anonymous | User                                                                                       | Admin                       | Companion                                                         |
| --------------------------------------------------------------------------------------------- | --------- | ------------------------------------------------------------------------------------------ | --------------------------- | ----------------------------------------------------------------- |
| Google/GitHub registration (Web broker), login, verify email, reset password                                                 | ✅        | ✅                                                                                         | ✅                          | ❌                                                                |
| Read/update own profile, preferences, goals                                                   | ❌        | 🔒                                                                                         | 🔒                          | ❌                                                                |
| Request deletion / export of own account                                                      | ❌        | 🔒                                                                                         | 🔒                          | ❌                                                                |
| Focus sessions: create/command/read                                                           | ❌        | 🔒                                                                                         | 🔒                          | read `{phase, runState}` of scoped session only                   |
| Post distraction events                                                                       | ❌        | 🔒 (own session)                                                                           | 🔒                          | ❌                                                                |
| Emit `companion:signal`                                                                       | ❌        | ❌                                                                                         | ❌                          | scoped session only                                               |
| Emit `companion:calibration`, receive `companion:hand-profile`                                | ❌        | ❌                                                                                         | ❌                          | own user's web sockets while unbound; the session host once bound |
| Emit `companion:hand-profile`                                                                 | ❌        | 🔒 (own companions)                                                                        | 🔒 (own companions)         | ❌                                                                |
| Emit `companion:check-reset` (companion receives)                                             | ❌        | 🔒 session host socket only, to companions bound to that session                           | 🔒 same as User             | receive only, once bound                                          |
| Calibration profiles, distraction targets                                                     | ❌        | 🔒                                                                                         | 🔒                          | ❌                                                                |
| Browser enrichment (request only)                                                             | ❌        | 🔒 (own active SCREEN focus interval; separate current consent, host/tab binding)          | Same ownership restrictions | ❌                                                                |
| Screen checks                                                                                 | ❌        | 🔒 (own active session)                                                                    | 🔒                          | ❌                                                                |
| Analytics                                                                                     | ❌        | 🔒                                                                                         | 🔒                          | ❌                                                                |
| Tasks, calendar (events, availability, fixed/flexible blocks, task blocks), habits, hydration | ❌        | 🔒                                                                                         | 🔒                          | ❌                                                                |
| Read media catalog & presets                                                                  | ❌        | ✅                                                                                         | ✅                          | ❌                                                                |
| Manage media assets, presets, achievement catalog                                             | ❌        | ❌                                                                                         | 🅰                           | ❌                                                                |
| Notifications, push subscriptions                                                             | ❌        | 🔒                                                                                         | 🔒                          | ❌                                                                |
| Create pairing codes                                                                          | ❌        | 🔒                                                                                         | 🔒                          | ❌                                                                |
| Claim `CAMERA_COMPANION` code (backup plan, not issued)                                       | ❌        | ❌                                                                                         | ❌                          | ❌                                                                |
| Create or cancel a Companion Offer                                                            | ❌        | 🔒 own offers, web client                                                                  | 🔒 same as User             | ❌                                                                |
| Receive and accept a Companion Offer                                                          | ❌        | 🔒 own offers, registered ANDROID device of the same user; another user's offer → 404      | 🔒 same as User             | ❌                                                                |
| Claim `ANDROID_LOCKDOWN` code                                                                 | ❌        | 🔒 same user, ANDROID client                                                               | 🔒                          | ❌                                                                |
| Devices and enforcement settings/rules (web and Android P1)                                   | ❌        | 🔒                                                                                         | 🔒                          | ❌                                                                |
| Edit Android app profiles and category mappings (P2)                                          | ❌        | 🔒 from web or Android                                                                     | 🔒                          | ❌                                                                |
| Supply a live Android pickup signal (P2, privacy-gated)                                       | ❌        | 🔒 selected, opted-in paired Android installation bound to own active desktop session only | Same restrictions           | ❌                                                                |
| Large tasks, documents, AI jobs (P3)                                                          | ❌        | 🔒                                                                                         | 🔒                          | ❌                                                                |
| List public rooms, read leaderboards (P4)                                                     | ❌        | ✅                                                                                         | ✅                          | ❌                                                                |
| Join room                                                                                     | ❌        | ✅ (public, or private with valid code)                                                    | ✅                          | ❌                                                                |
| Room host actions (P4)                                                                        | ❌        | room `HOST` only                                                                           | room `HOST` only            | ❌                                                                |

P2 pickup authority does not grant the Android installation permission to create or close violations, auto-pause, auto-resume, or become host. Only the session host can submit VIOLATION events. Reject stale, unbound or revoked pickup evidence; feature-disabled Android surfaces follow BR-GEN-06. The column “Companion” means the restricted camera companion, not a signed-in Android device.

## 5. Room Roles (Phase 4)

| Action                                                      | HOST                   | PARTICIPANT            |
| ----------------------------------------------------------- | ---------------------- | ---------------------- |
| Update room name/visibility/max participants                | ✅                     | ❌                     |
| Regenerate invite code                                      | ✅                     | ❌                     |
| Control room timer                                          | ✅                     | ❌                     |
| Remove a participant                                        | ✅                     | ❌                     |
| Close room                                                  | ✅                     | ❌                     |
| Leave room, toggle own video/mic, toggle `followsRoomTimer` | ✅                     | ✅                     |
| Get LiveKit token                                           | ✅ (while participant) | ✅ (while participant) |

Room membership is checked on every room request and every room socket subscription. Non-participants receive `404 ROOM_NOT_FOUND` for private rooms.

**Focus setup (CR-0051):** Passive webcam readiness uses existing user consent, granted browser permission, an available camera and valid calibration. It does not create consent, ask for access, start a camera or send frames. Screen sharing and phone pairing remain explicit.

## 6. Client-Side Authorization

Clients MAY hide UI based on role or status for UX, but the API is the only enforcement point. Never rely on route guards, hidden buttons, or extension/Android checks for security.

**SCREEN host authority.** Only the authenticated owning host may choose a mode at setup or suspend/resume its screen checks. Browser-only consent does not grant enrichment, extension access or access from another host. Revoke SCREEN consent to stop processing in either mode.

CR-0034: Private profile pronouns are available only to the authenticated owner. They are excluded from public surfaces and external identity providers.

CR-0035: Profile status and avatar are available only to the authenticated owner; they are not public or provider data.
