# CR-0020: Task subtasks, hierarchical deadlines, and the unified task/planner model

| Field                         | Value                                                                            |
| ----------------------------- | -------------------------------------------------------------------------------- |
| Status                        | APPLIED                                                                          |
| Requested by                  | User (chat)                                                                      |
| Date                          | 2026-12-03                                                                       |
| Phase                         | P1 (subtasks + deadlines); P3 re-spec (planner unification)                      |
| Type                          | NEW_FEATURE · CHANGE_BEHAVIOR                                                    |
| Breaking for implemented code | yes (M2-02 tasks API/web: `parentId`, DONE cascade, scoped reorder, new errors)  |

## 1. Request (verbatim)

> For the task, now, it will include a subtask, which means, a task can have child tasks. And then, for each main tasks you can set a main deadline, as well as deadline for each sub tasks.

Follow-up (same chat, when asked how this interacts with the P3 planner):

> Basically they are the same. Perhaps, the entire task should be converted to a comprehensive planner like this one.

## 2. Interpretation

- A **Task** gains an optional `parentId`: any task (not only roots) may have **subtasks** at **unlimited depth**; one unified `Task` entity remains (glossary: single unified entity).
- Every task at every level keeps the existing **date-only `dueDate`** field: the "main deadline" is the root task's `dueDate`, each subtask may set its own.
- A subtask `dueDate` later than its nearest ancestor's `dueDate` is **allowed** and flagged (computed, not stored); no hard rejection.
- Marking a task `DONE` **cascades `DONE`** (with `completedAt`, BR-TLS-02) to all non-done descendants; sessions (BR-SES-18), task blocks (BR-CAL-04) and the session task panel accept tasks at **any level**.
- The P3 **Large Task / planner** is **unified into the Task hierarchy**: a root task submitted for planning is the project; AI-proposed items become subtasks; stages (milestones) become intermediate grouping tasks with optional target deadlines. The `LargeTask` and `LargeTaskMilestone` entities disappear from the model (P3 is not yet implemented, so this is a docs re-spec only).
- Planner deadlines become date-only `dueDate` values; the scheduler treats a due date as **end of local day** (23:59) for cutoffs, replacing `deadlineAt` instants.
- New limits: max subtasks per parent (`TASK_SUBTASKS_PER_PARENT_MAX` = 50); the hierarchy is bounded globally by the existing `TASK_ACTIVE_MAX` = 2000 non-done tasks; no separate depth cap (user decision: unlimited depth).

## 3. Decisions

| #   | Question                                                                         | Decision                                                                                                    | Decided by                            |
| --- | -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| 1   | Nesting depth                                                                    | Unlimited depth, guarded by per-parent and global caps (no depth constant)                                  | User                                  |
| 2   | Deadline format and relation between parent/subtask deadlines                     | Reuse existing date-only `dueDate` at every level; a later subtask deadline only warns, never rejects       | User (recommended option accepted)    |
| 3   | Parent marked DONE with open subtasks                                            | Parent `DONE` completes all non-done descendants; reopening the parent clears only its own `completedAt` (descendants stay `DONE` until individually reopened) | User (recommended option accepted)    |
| 4   | Sessions / task blocks on subtasks                                               | Tasks at any level can be selected for sessions, dragged to the calendar and quick-added                    | User (recommended option accepted)    |
| 5   | Relation to the P3 planner                                                       | Unify: Task replaces `LargeTask` — the planner operates on the task hierarchy; stages become intermediate tasks with optional target deadlines (agent detail recorded here, confirm at approval) | User (recommended option accepted)    |
| 6   | Phase / delivery                                                                 | New P1 work package (M6-07) for subtasks + deadlines; P3 planner WPs re-specified around the unified model  | User (recommended option accepted)    |
| 7   | Subtask creation & reorder                                                       | `POST /tasks` accepts optional `parentId`; `POST /tasks/reorder` becomes scoped (`parentId?` + ids of that parent's children; absent = roots) | Agent recommendation (confirm at approval) |
| 8   | Parent validation                                                                | `parentId` must reference an owned, non-`DRAFT`, non-`DONE` task and must not create a cycle; violations → `400 TASK_PARENT_INVALID` | Agent recommendation (confirm at approval) |
| 9   | Deleting a parent                                                                | Cascade: subtasks and their future `PLANNED` blocks are deleted with the parent; UI asks for confirmation   | Agent recommendation (confirm at approval) |
| 10  | Deadline reminders for subtasks                                                  | None added in P1: deadlines surface via existing filters (overdue/today) and the dashboard "tasks due today"; `DEADLINE_APPROACHING` (P3) applies to the root task only, as today | Agent recommendation (confirm at approval) |
| 11  | Existing flat tasks                                                              | Unchanged behavior: `parentId = null` tasks keep the current list, reorder, filters and panel semantics      | Agent recommendation                   |

## 4. Impact Analysis

### 4.1 Documentation edits (in apply order)

| #    | File & section                                        | Edit                                                                                                                                                                                                                              | New/changed IDs                                                     |
| ---- | ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| 1    | `docs/product/scope.md` §2 "To-do List" bullet        | Rewrite: create, update, organize (unlimited-depth subtasks) and track tasks with a due date at every level; a parent's due date is the main deadline                                               | —                                                                   |
| 2    | `docs/product/scope.md` §"Phase 3 — AI Planner for Large Tasks" | Reframe as planning over the unified task hierarchy: a root task with subtasks (and documents) is submitted for planning; items and stages are subtasks. Remove `LargeTask` vocabulary per glossary deprecations | —                                                                   |
| 3    | `docs/business/glossary.md` §4                        | Update `Task` (parent/subtask), `Draft Task`; add `Subtask`, `Parent Task`, `Root Task`, `Task Hierarchy`, `Task Document`, `Stage Task`, `Task Deadline` (date-only, end-of-local-day for scheduling) | New terms                                                           |
| 4    | `docs/business/glossary.md` §8 (legacy)               | Deprecate `Large Task`, `Large Task Document`, `Milestone (stage)`, `Breakdown` (→ hierarchy terms above)                                                                                          | Deprecated terms                                                    |
| 5    | `docs/business/feature-rules.md` §7                   | Add BR-TLS-13 (hierarchy structure, ownership, cycle guard, `TASK_SUBTASKS_PER_PARENT_MAX`), BR-TLS-14 (deadline warning rule), BR-TLS-15 (DONE cascade + reopen semantics), BR-TLS-16 (reorder scoped per parent) | BR-TLS-13…16 (new)                                                  |
| 6    | `docs/business/feature-rules.md` §10 (BR-PLN)         | Rewrite the planner rules for the unified model: root `Task` as project, subtasks as items, stage tasks with nondecreasing optional target deadlines, `dueDate` end-of-local-day cutoffs; no `LargeTask` entity | BR-PLN-* (reworded; IDs preserved, never renumbered)                |
| 7    | `docs/business/feature-rules.md` §13                  | Add `TASK_SUBTASKS_PER_PARENT_MAX` = 50; note the global `TASK_ACTIVE_MAX` bound and end-of-local-day deadline semantics                                                                           | `TASK_SUBTASKS_PER_PARENT_MAX`                                      |
| 8    | `docs/business/domain-model.md` §5.1 Task             | Add `parentId` (uuid?, owned, non-DRAFT/non-DONE, acyclic), state cascade-delete and DONE-cascade rules; `dueDate` note (nearest-ancestor warning computed)                                        | —                                                                   |
| 9    | `docs/business/domain-model.md` §8 (LargeTask/Milestone/Document) | Merge into the Task hierarchy: documents attach to the root planning task; `LargeTaskMilestone` removed in favor of stage tasks; keep §8 numbering as deprecated/rewritten sections | —                                                                   |
| 10   | `docs/features/productivity-tools.md` §A              | Amend FR-TLS-01 (`parentId`, DONE cascade), FR-TLS-02 (scoped reorder), FR-TLS-03 (subtask filter/ancestor warning), FR-TLS-05a (panel includes subtasks, deduped); add FR-TLS-25 (subtask CRUD via `parentId` + validation), FR-TLS-26 (nested list UI with expand/collapse, indent, per-level due-date pickers, ancestor-deadline warning), FR-TLS-27 (delete-parent confirmation cascade) | FR-TLS-01/02/03/05a (changed), FR-TLS-25…27 (new)                  |
| 11   | `docs/features/productivity-tools.md` §A API table    | `POST /tasks` accepts `parentId`; `POST /tasks/reorder` request `{ parentId?, ids }`; `Task` responses include `parentId`, `subtaskCount`, `deadlineAfterAncestor`; errors `TASK_PARENT_INVALID`, `TASK_SUBTASK_LIMIT` | New error codes                                                     |
| 12   | `docs/features/productivity-tools.md` §Acceptance     | Add AC-TLS-16 (subtask CRUD + warning flag), AC-TLS-17 (DONE cascade + reopen), AC-TLS-18 (scoped reorder persistence), AC-TLS-19 (nested UI collapse state)                                      | AC-TLS-16…19                                                        |
| 13   | `docs/features/focus-sessions.md` §2/§3/§8            | Task selection and quick-add accept any level (BR-SES-18/23 wording: subtasks inherit the parent's `parentId` chain); no new rules                                                                | —                                                                   |
| 14   | `docs/features/calendar.md` §2/§4                     | Task blocks may reference any owned non-DRAFT non-DONE task (BR-CAL-04 unchanged — confirm wording covers subtasks); deadline markers (P3) point to root task `dueDate`                            | —                                                                   |
| 15   | `docs/features/analytics.md`                          | Reword P3 large-task references to root-task/subtree totals; per-task attribution (BR-PRD-11) unchanged at every level                                                                            | —                                                                   |
| 16   | `docs/features/planner.md`                            | Re-specify around the unified hierarchy: `POST /tasks/:id/plan` style flow, documents on the root task, AI items → subtasks, stage tasks with targets, `dueDate` (date-only, end-of-local-day) replaces `deadlineAt`; keep FR-PLN/AC-PLN IDs, reword content | FR-PLN-*, AC-PLN-* (reworded)                                       |
| 17   | `docs/features/README.md`                             | Update the productivity-tools and planner row descriptions                                                                                                                                        | —                                                                   |
| 18   | `docs/architecture/database.md` §3                    | `tasks` gains `parent_id` (self FK, cascade) + index; `large_tasks` / `large_task_milestones` rows marked P3-unified (removed from the plan; never implemented); JSON-column list updated for moved planner fields | —                                                                   |
| 19   | `docs/architecture/api.md` §7                         | Jobs unchanged (`deadline-reminders` covers root-task deadlines); error-code list gains `TASK_PARENT_INVALID`, `TASK_SUBTASK_LIMIT` if enumerated there                                                | —                                                                   |
| 20   | `docs/architecture/overview.md` §planner flow         | Reword the document → analysis → scheduler flow to the unified task hierarchy                                                                                                                     | —                                                                   |
| 21   | `docs/ROADMAP.md` M6 table                           | Add M6-07 "Task subtasks & hierarchical deadlines" (P1) after M6-06; note it may be pulled forward at the user's request (M5-01 precedent)                                                        | M6-07 (new WP)                                                      |
| 22   | `docs/ROADMAP.md` M9/M10 rows                        | Reword M9-02, M9-03, M10-01…03 for the unified model (no `LargeTask` entity); M9-01/M9-04/M10-04 unchanged                                                                                       | —                                                                   |
| 23   | `docs/PROJECT_STATE.md`                               | M2-02 note: implemented code predates `parentId` (known issue → fixed by M6-07); Active Work row; status log entry                                                                              | —                                                                   |
| 24   | `docs/CHANGELOG.md` `[Unreleased]`                    | Add the subtasks/hierarchical-deadlines entry (user-visible once M6-07 lands)                                                                                                                     | —                                                                   |

### 4.2 Code & roadmap impact

| Area                                          | Impact                                                                                                                                                                                                                                      |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Implemented WPs affected (from PROJECT_STATE) | **M2-02 Tasks** (schema + `tasks` table, DONE semantics, reorder, list/detail, web `/tasks`) — behavior now diverges; fixed by M6-07. **M2-04/M2-05/M5-03/M5-05**: minor (task selection labels, dashboard due tasks already level-agnostic) — verify, likely no code change |
| New / changed WPs in ROADMAP                  | New **M6-07** (P1): `parentId` column + migration, schemas, error codes, service/controller/reorder/DONE cascade, web nested list + due-date pickers + warning, tests, i18n. M9/M10 WPs re-specified (not started)                                                       |
| Database / API breaking?                     | DB: additive migration `tasks.parent_id` (self-FK `cascade`, index) — non-destructive. API: `POST /tasks/reorder` request shape extends (`parentId?`); `Task` response adds fields; **new behavior**: parent DONE cascades (was: no descendants existed) — additive, not contract-breaking |
| New dependencies / ADR needed?                | No new dependencies; no ADR (no technology decision; recursive queries use existing Drizzle/PostgreSQL)                                                                                                                                      |

### 4.3 Risks & open points

- The planner unification (decision 5) is the largest part: it rewrites P3 specs that were reviewed but not implemented. Confirm the stage-as-intermediate-task detail (recorded in decision 5) at approval.
- Unlimited depth + cascade operations need cycle guards and transactional subtree queries; with `TASK_ACTIVE_MAX` = 2000 the worst case stays bounded.
- `DELETE /tasks/:id` now cascades to subtasks — destructive; the UI must warn (decision 9).
- Doc conflict noticed while drafting (pre-existing): `docs/change-requests/README.md` lists **two different CR-0015 files** (`CR-0015-correct-ac-cal-02-dst-fixture.md` and `CR-0015-browser-registration-foundation.md`). Not caused by this CR; flagging per AGENTS §2.1. Numbering continues from CR-0018.
- P1 has no subtask deadline reminders (decision 10); if reminders are wanted, that is a follow-up CR (notification catalog impact).

## 5. Application Log

| Commit | Summary |
| ------ | ------- |
| 8bc67d8 | propose CR-0019 (renumbered to CR-0020 at the origin/master merge to resolve the duplicate ID) |
| 8149f23 | product scope: hierarchy bullets + Phase 3 planner reframe |
| bf2068e | glossary terms + BR-TLS-13…16 and `TASK_SUBTASKS_PER_PARENT_MAX` |
| 63f2e2c | BR-PLN rules restated on the task hierarchy |
| 000d9d7 | date-only deadline cutoff in the work-window rule |
| 6f5e91c | domain model: `parentId`, §8 planning attributes on root Task |
| 920d78a / 3ecd194 | productivity-tools FR-TLS-01…03/05a amendments, FR-TLS-25…27, API/UI/AC-TLS-16…19 |
| 245f16a | planner.md re-specified on the hierarchy (`/planner/*` routes) |
| b01ec99 | feature-spec vocabulary sweep (sessions, calendar, analytics, android, README) |
| f6223eb | architecture/product sweep (database, api, ai, realtime, overview, storage, standards) |
| 9600861 | user journeys step 6 rewrite |
| 4592af4 | ROADMAP: M6-07 added, M9/M10 reworded |
| 20e1849 | PROJECT_STATE: M6-07 row, known issue 31, status log |
| (final) | CHANGELOG [Unreleased] entries; CR set APPLIED |

`pnpm docs:check`: pass (after every commit; 1388 IDs, 0 errors)
