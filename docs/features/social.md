# Feature: Social Productivity — Study Rooms, Leaderboards, Achievements

| Phase | Domain keys                             | Depends on                                                             | Rules                                                                                                                          |
| ----- | --------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| P4    | `rooms`, `leaderboards`, `achievements` | focus-sessions, analytics, notifications, users (public profile prefs) | BR-SOC-*, [permissions.md §5](../business/permissions.md#5-room-roles-phase-4), [ADR 0015](../adr/0015-livekit-study-rooms.md) |

## 1. Purpose

Add social accountability: study together in virtual rooms with optional video, compete on opt-in leaderboards, and earn achievements and streak rewards.

## 2. Scope

**In:** public/private rooms, join/leave, host controls, shared room timer with follow option, participant status tiles, LiveKit video/audio, room chat **out**, leaderboards (global + room), public display name opt-in, achievements catalog and unlocking, personal records, focus streaks with freezes.
**Out:** text chat, friends/following, recording, screen sharing in rooms, moderation tooling beyond host remove/close, rewards with monetary value.

## 3. User Flows

1. **Rooms list** (`/rooms`): public open rooms (name, host public name, participants n/max, timer state), "Create room", "Join with code".
2. **Create:** name, visibility, max participants, video on/off, optional shared timer config → room page as host.
3. **Room page** (`/rooms/[id]`): video grid (LiveKit) or avatar tiles; each tile shows public name + session phase/remaining (+ "distracted" badge if that user shares it); controls: camera, mic (default off), follow room timer toggle, leave; host: timer controls, settings, invite code copy/regenerate, remove participant, close.
4. **Focusing in a room:** starting a focus session while in a room sets `roomId`; following participants' sessions mirror host timer commands (BR-SOC-10). Personal monitoring continues locally; the camera stream can be shared to the room and used for monitoring simultaneously (same `MediaStream`).
5. **Leaderboards** (`/leaderboards`): tabs by metric × period; global top 100 + "You" row; opt-in prompt if not opted in; room board tab inside rooms.
6. **Achievements** (`/achievements`): grid of catalog with locked/unlocked, unlock dates; personal records; streak card with freezes.

## 4. Functional Requirements

| ID        | Requirement                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FR-SOC-01 | Rooms per BR-SOC-08/09; max participants 2–16; creating a room while in another room → `409 ROOM_ALREADY_JOINED`.                                                                                                                                                                                                                                                                                                                                                                                               |
| FR-SOC-02 | LiveKit token: `POST /rooms/:id/livekit-token` returns a JWT (TTL 1 h) with identity = user id, name = public display name, grants: `roomJoin`, `canPublish` (camera/mic), `canSubscribe`, no `roomAdmin`, `canPublishData = false`. LiveKit room name = room id.                                                                                                                                                                                                                                               |
| FR-SOC-03 | Joining a room requires `publicDisplayName` set (prompt to set it); room participation does not require leaderboard opt-in.                                                                                                                                                                                                                                                                                                                                                                                     |
| FR-SOC-04 | Room timer state lives on `StudyRoom.timerState`; host commands: `POST /rooms/:id/timer/{start,pause,resume,skip-break,stop}`; emitted as `room:timer`. Followers' clients translate each into their own session command; joining mid-phase while following starts the user's session aligned to the room phase's remaining time (first phase shortened).                                                                                                                                                       |
| FR-SOC-05 | Participant status shared via `room:participant-status` events derived from each participant's `session:updated` (phase, runState, remaining) and, only if `shareFocusStatusInRooms`, `distracted: boolean`.                                                                                                                                                                                                                                                                                                    |
| FR-SOC-06 | Leaderboards per BR-SOC-01…04 computed by the `leaderboards` repeatable job into `leaderboard_entries`; read endpoints only read snapshots.                                                                                                                                                                                                                                                                                                                                                                     |
| FR-SOC-07 | Achievements catalog seeded from `packages/shared/src/constants/achievements.ts` (keys, category, threshold, icon, i18n keys) into the `achievements` table; admins may deactivate (admin.md). Evaluation per BR-SOC-07 via `AchievementEvaluator` with one pure rule function per category.                                                                                                                                                                                                                    |
| FR-SOC-08 | Initial catalog: `FIRST_SESSION` (1 completed), `SESSIONS_10/50/100/500`, `FOCUS_HOURS_10/50/100/500` (productive hours), `STREAK_3/7/30/100`, `PERFECT_SESSION` (≥ 25 min focus, monitored, productivity ≥ 95%), `NO_DISTRACTION_50` (50 consecutive monitored minutes without violation), `EARLY_BIRD` (completed session starting before 07:00 local), `NIGHT_OWL` (after 22:00), `GOAL_DAILY_7` (daily goal 7 days in a row), `GOAL_WEEKLY_4`, `ROOM_FIRST` (first completed session in a room), `ROOM_10`. |
| FR-SOC-09 | Personal records computed on read from stored metrics: longest session productive time, best productivity % (≥ 25 min), longest violation-free focus stretch, best day productive time, longest streak.                                                                                                                                                                                                                                                                                                         |
| FR-SOC-10 | Streak per BR-SOC-05/06, stored in `FocusStreak`; `STREAK_AT_RISK` notification job at 20:00 local.                                                                                                                                                                                                                                                                                                                                                                                                             |
| FR-SOC-11 | Rate limits: room creation 10/hour/user; join 30/hour/user; LiveKit token 60/hour/user.                                                                                                                                                                                                                                                                                                                                                                                                                         |

## 5. Data

`StudyRoom`, `RoomParticipant`, `Achievement`, `UserAchievement`, `FocusStreak`, `LeaderboardEntry`, `UserPreferences` (leaderboard/public name/share status), `FocusSession.roomId` — [domain-model.md §9](../business/domain-model.md#9-social-phase-4).

## 6. API

| Method & path                            | Request                                | Response                                                                    | Errors                                                                   |
| ---------------------------------------- | -------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `GET /rooms`                             | `page`, `limit`                        | `Paginated<RoomSummary>` (public, open)                                     | —                                                                        |
| `POST /rooms`                            | `CreateRoomSchema`                     | `201 RoomDetail` (+ `inviteCode` once if private)                           | `ROOM_ALREADY_JOINED`, `USER_PUBLIC_NAME_REQUIRED`                       |
| `GET /rooms/current`                     | —                                      | `{ room: RoomDetail \| null }`                                              | —                                                                        |
| `GET /rooms/:id`                         | —                                      | `RoomDetail`                                                                | `ROOM_NOT_FOUND`                                                         |
| `PATCH /rooms/:id`                       | `UpdateRoomSchema`                     | `RoomDetail`                                                                | `ROOM_NOT_FOUND`, `ROOM_FORBIDDEN`                                       |
| `POST /rooms/:id/join`                   | `{ inviteCode? }`                      | `RoomDetail`                                                                | `ROOM_FULL`, `ROOM_CLOSED`, `ROOM_INVITE_INVALID`, `ROOM_ALREADY_JOINED` |
| `POST /rooms/join-by-code`               | `{ inviteCode }`                       | `RoomDetail`                                                                | 〃                                                                       |
| `POST /rooms/:id/leave`                  | —                                      | `204`                                                                       | —                                                                        |
| `POST /rooms/:id/invite-code`            | —                                      | `{ inviteCode }`                                                            | `ROOM_FORBIDDEN`                                                         |
| `DELETE /rooms/:id/participants/:userId` | —                                      | `204`                                                                       | `ROOM_FORBIDDEN`                                                         |
| `POST /rooms/:id/close`                  | —                                      | `204`                                                                       | `ROOM_FORBIDDEN`                                                         |
| `POST /rooms/:id/timer/:action`          | timer config for `start`               | `RoomTimerState`                                                            | `ROOM_FORBIDDEN`, `ROOM_TIMER_INVALID_TRANSITION`                        |
| `PATCH /rooms/:id/me`                    | `{ followsRoomTimer }`                 | `RoomParticipant`                                                           | —                                                                        |
| `POST /rooms/:id/livekit-token`          | —                                      | `{ token, url }`                                                            | `ROOM_NOT_FOUND`                                                         |
| `GET /leaderboards`                      | `metric`, `period`, `scope`, `roomId?` | `{ entries: LeaderboardEntry[], me: LeaderboardEntry \| null, computedAt }` | `LEADERBOARD_NOT_ELIGIBLE` (for `me` only → null)                        |
| `GET /achievements`                      | —                                      | `{ catalog: AchievementWithStatus[] }`                                      | —                                                                        |
| `GET /users/me/records`                  | —                                      | `PersonalRecordsSchema`                                                     | —                                                                        |
| `GET /users/me/streak`                   | —                                      | `FocusStreak`                                                               | —                                                                        |

## 7. Realtime Events

`room:state` (room detail changes), `room:timer`, `room:participant-joined`, `room:participant-left`, `room:participant-status`, `room:closed` — all to `room:{id}`; `achievement:unlocked` is delivered as a notification.

## 8. UI

Routes `/rooms`, `/rooms/[id]`, `/leaderboards`, `/achievements`; settings `/settings/social` (opt-in, public name, share distraction status). Video uses `livekit-client` with a small wrapper in `apps/web/features/rooms/media/`; no LiveKit UI kit required (minimal addition: `@livekit/components-react` allowed if it reduces code).

## 9. Platform Notes

Android P5: rooms (LiveKit Android SDK), leaderboards, achievements.

## 10. Acceptance Criteria

| ID        | Criterion                                                                                                        |
| --------- | ---------------------------------------------------------------------------------------------------------------- |
| AC-SOC-01 | A user cannot be in two rooms; joining a second returns 409.                                                     |
| AC-SOC-02 | Private room join with wrong code → 404/`ROOM_INVITE_INVALID`; after regeneration the old code fails.            |
| AC-SOC-03 | Host leaves → longest-present participant becomes host; last participant leaves → room closes after 5 min (job). |
| AC-SOC-04 | Followers receive `room:timer` and their sessions pause within 2 s of the host pausing.                          |
| AC-SOC-05 | Leaderboard excludes non-opted-in users and unmonitored sessions; ties share rank.                               |
| AC-SOC-06 | `PRODUCTIVITY_RATE` omits users with < 60 monitored focus minutes in the period.                                 |
| AC-SOC-07 | Streak: counted days Mon–Sun (7) grants one freeze; missing Monday consumes it and the streak continues.         |
| AC-SOC-08 | Completing the first session unlocks `FIRST_SESSION` exactly once.                                               |
| AC-SOC-09 | LiveKit token grants match FR-SOC-02 (decoded in test).                                                          |
| AC-SOC-10 | A participant with `shareFocusStatusInRooms = false` never exposes `distracted` in room events.                  |

## 11. Test Requirements

Unit: streak/freeze function, achievement rules, ranking function. API e2e: rooms lifecycle, leaderboards job with seeded data, token claims. Playwright: two browser contexts in one room (video disabled), timer follow.
