# CR-0004: Study Room collaboration — voting, polls, breakout groups, random chooser

| Field                         | Value                   |
| ----------------------------- | ----------------------- |
| Status                        | PROPOSED                |
| Requested by                  | User (chat, 2026-12-01) |
| Date                          | 2026-12-01              |
| Phase                         | P4                      |
| Type                          | NEW_FEATURE             |
| Breaking for implemented code | no (P4 not implemented) |

## 1. Request (verbatim)

> A collaborative virtual study room feature, with meeting feature (using both voice and audio optionally), with voting, breakout rooms, and random user chooser.

## 2. Interpretation

- The requested "collaborative virtual study room with meeting feature (voice and audio optionally)" is the already-specced Phase 4 **Study Room** ([features/social.md](../features/social.md), [ADR 0015](../adr/0015-livekit-study-rooms.md)): LiveKit video/audio, both optional, mic default off, never recorded (FR-SOC-02, BR-SOC-11). No media behavior changes.
- What is new and needs specifying: **voting** (structured **Room Polls** openable by any participant, plus **Timer-Action Votes** that, when passed, execute the same room-timer command as the host), **breakout groups** (host-assigned sub-rooms inside the same Study Room), and a **random chooser** (host-triggered, server-side uniform random pick of one participant, broadcast to the room).
- Breakout groups are sub-rooms of one Study Room, so BR-SOC-08 ("at most one room at a time") is preserved unchanged; the main change is a semantic clarification, not a rule change.
- Host-only timer control (permissions §5) is relaxed only via passed Timer-Action Votes; direct commands remain host-only.
- All of it is Phase 4 scope behind `FEATURE_SOCIAL`; nothing is pulled into the current phase.
- Social features remain opt-in motivation tools for individuals, not team management (scope.md P4 objective).

## 3. Decisions

| #   | Question                                                 | Decision                                                                                                    | Decided by                  |
| --- | -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | --------------------------- |
| 1   | New feature or extension of the existing P4 Study Rooms? | Extend `features/social.md` (one social feature set).                                                       | user (agent recommendation) |
| 2   | "voice and audio" — media change?                        | No: keep LiveKit optional video + audio, default off, never recorded.                                       | user (agent recommendation) |
| 3   | Voting scope                                             | Room timer actions **and** participant-started polls; majority wins, short duration.                        | user (agent recommendation) |
| 4   | Breakout room model                                      | Host-assigned groups; one group at a time; host broadcast-return merges everyone back.                      | user (agent recommendation) |
| 5   | Random chooser trigger and use                           | Host-triggered server-side pick of one participant, broadcast as a room event (e.g. pick someone to share). | user (agent recommendation) |
| 6   | Phase placement                                          | Stays P4 / M11 behind `FEATURE_SOCIAL`; no current-phase impact.                                            | user (agent recommendation) |
| 7   | Chooser persistence                                      | Ephemeral: broadcast event only, not stored (no achievement/analytics use).                                 | agent recommendation        |

## 4. Impact Analysis

### 4.1 Documentation edits (in apply order)

| #   | File & section                                    | Edit                                                                                                                                                                                                                                                                                                                                                                                                                        | New/changed IDs                                                                                                                                                                                                        |
| --- | ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `docs/product/scope.md` P4 §1 Virtual Study Rooms | Add bullets: in-room voting/polls, breakout groups, random chooser (collaborative tools, still not team features)                                                                                                                                                                                                                                                                                                           | —                                                                                                                                                                                                                      |
| 2   | `docs/business/glossary.md`                       | Add terms: Room Poll, Timer-Action Vote, Breakout Group, Random Chooser                                                                                                                                                                                                                                                                                                                                                     | —                                                                                                                                                                                                                      |
| 3   | `docs/business/feature-rules.md` §11              | Add BR-SOC-12 (polls/timer votes), BR-SOC-13 (breakout groups), BR-SOC-14 (random chooser)                                                                                                                                                                                                                                                                                                                                  | BR-SOC-12…14 (new)                                                                                                                                                                                                     |
| 4   | `docs/business/feature-rules.md` §13              | Add constants: `ROOM_POLL_MIN/MAX_OPTIONS`, `ROOM_POLL_MAX_QUESTION_CHARS`, `ROOM_POLL_MAX_OPTION_CHARS`, `ROOM_POLL_DURATION_MIN/MAX_SECONDS`, `ROOM_POLL_DEFAULT_DURATION_SECONDS`, `ROOM_BREAKOUT_MIN/MAX_GROUPS`, `ROOM_CHOOSER_RATE_PER_HOUR`                                                                                                                                                                          | new constants                                                                                                                                                                                                          |
| 5   | `docs/business/domain-model.md` §9                | Add §9.7 `RoomPoll`, §9.8 `RoomVote`, §9.9 `BreakoutGroup`; extend §9.2 `RoomParticipant` with `activeBreakoutGroupId?`                                                                                                                                                                                                                                                                                                     | RoomPoll, RoomVote, BreakoutGroup (new)                                                                                                                                                                                |
| 6   | `docs/business/permissions.md` §5                 | Add rows: open poll (any participant), vote (any participant), close poll early (host or poll creator), create/return breakout groups (host), trigger chooser (host)                                                                                                                                                                                                                                                        | —                                                                                                                                                                                                                      |
| 7   | `docs/features/social.md`                         | §2 scope In/Out; §4 FR-SOC-12…16 (polls, timer-action votes, breakouts, chooser, rate limits); §5 data; §6 API rows (`POST /rooms/:id/polls`, `POST /rooms/:id/polls/:pollId/vote`, `POST /rooms/:id/breakouts`, `POST /rooms/:id/breakouts/return`, `POST /rooms/:id/chooser`); §7 events (`room:poll`, `room:breakout`, `room:chooser`); §8 UI (poll card, breakout grid, chooser animation); §10 AC-SOC-11…17; §11 tests | FR-SOC-12…16, AC-SOC-11…17 (new); error codes `ROOM_POLL_OPEN_EXISTS`, `ROOM_POLL_NOT_FOUND`, `ROOM_POLL_CLOSED`, `ROOM_POLL_OPTIONS_INVALID`, `ROOM_BREAKOUT_ACTIVE`, `ROOM_BREAKOUT_INVALID` (new, `error-codes.ts`) |
| 8   | `docs/architecture/realtime.md` §5                | Add `room:poll`, `room:breakout`, `room:chooser` to the event catalog (S→C, `room:{id}`, P4)                                                                                                                                                                                                                                                                                                                                | —                                                                                                                                                                                                                      |
| 9   | `docs/architecture/database.md` §3                | Add tables `room_polls`, `room_votes`, `breakout_groups` (P4, FK indexes); `room_participants` gains `active_breakout_group_id`                                                                                                                                                                                                                                                                                             | —                                                                                                                                                                                                                      |
| 10  | `docs/ROADMAP.md` Phase 4 / M11                   | Add M11-04 (voting, polls, chooser), M11-05 (breakout groups)                                                                                                                                                                                                                                                                                                                                                               | M11-04, M11-05 (new)                                                                                                                                                                                                   |
| 11  | `docs/CHANGELOG.md` `[Unreleased]`                | Add `docs:` entry                                                                                                                                                                                                                                                                                                                                                                                                           | —                                                                                                                                                                                                                      |

### 4.2 Code & roadmap impact

| Area                                          | Impact                                                                                                                                                                                                                                |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Implemented WPs affected (from PROJECT_STATE) | None — P4 is not implemented; M11 WPs are `Not started`.                                                                                                                                                                              |
| New / changed WPs in ROADMAP                  | M11-04 Voting, polls & random chooser (API + realtime + web; AC-SOC-11…13, 17) — _Done when_ those ACs pass. M11-05 Breakout groups incl. LiveKit sub-room names `<roomId>:<groupIndex>` (AC-SOC-14…16) — _Done when_ those ACs pass. |
| Database / API breaking?                      | No. New tables/columns and new endpoints only; P4 is unreleased and behind `FEATURE_SOCIAL`.                                                                                                                                          |
| New dependencies / ADR needed?                | None. ADR 0015 (LiveKit) already covers sub-room media; breakout groups reuse the same token grants (FR-SOC-02). Chooser RNG is server-side standard crypto randomness.                                                               |

### 4.3 Risks & open points

- Breakout groups multiply live LiveKit rooms per Study Room (up to `ROOM_BREAKOUT_MAX_GROUPS`); operational cost on the single VPS SFU should be watched at M11.
- Polls/chooser are abuse surfaces; rate limits (FR-SOC-16) and one-open-poll-per-room (BR-SOC-12) bound them.
- Room chat stays **out** of scope (unchanged); polls are structured voting, not free-text chat.
- Ties in Timer-Action Votes resolve to **no action** (status quo) — recorded in BR-SOC-12; no re-vote automation.
- M11 scope grows; v4.0.0 timing (M12 release) may shift — roadmap ordering unchanged.

## 5. Application Log

| Commit | Summary  |
| ------ | -------- |
| —      | Proposed |

`pnpm docs:check`: pass
