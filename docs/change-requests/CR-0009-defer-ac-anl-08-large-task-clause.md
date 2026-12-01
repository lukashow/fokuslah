# CR-0009: Defer the large-task clause of AC-ANL-08 to P3

| Field                         | Value         |
| ----------------------------- | ------------- |
| Status                        | PROPOSED      |
| Requested by                  | M2-05 review  |
| Date                          | 2026-12-01    |
| Phase                         | P1 → P3       |
| Type                          | CLARIFICATION |
| Breaking for implemented code | no            |

## 1. Request (verbatim)

> M2-05 MAJOR: `GET /analytics/tasks` always returns `largeTasks: []`, and the
> AC-ANL-08 test only asserts task T's total. AC-ANL-08 requires the amount "for
> T and for its large task", and the M2-05 roadmap done-when is "AC-ANL-01…08
> pass". Fix: implement large-task grouping from `focus_session_tasks`/
> `largeTaskId` (or file a CR changing AC-ANL-08); extend the e2e to assert the
> large-task total.

## 2. Interpretation

- Large tasks and large-task items are introduced by the AI Planner in **P3** (`features/planner.md`, `BR-PLN-*`). At M2 there is no `largeTaskId` column on `tasks` or on `focus_session_tasks`, and no large-task entity to group by.
- The M2 task model therefore cannot report a per-large-task total. Only the per-task half of AC-ANL-08 is implementable in M2.
- The per-task totals, top tasks and estimate accuracy required by FR-ANL-10 are implemented and tested now.
- When P3 lands, `GET /analytics/tasks.largeTasks` is populated from the planner's large-task grouping and AC-ANL-08's large-task clause becomes testable.

## 3. Decisions

| #   | Question                                      | Decision                                                                                       | Decided by                                   |
| --- | --------------------------------------------- | ---------------------------------------------------------------------------------------------- | -------------------------------------------- |
| 1   | Implement large-task grouping in M2 or defer? | Defer to P3: the entity and columns do not exist before the planner.                           | agent recommendation, awaiting user approval |
| 2   | What does AC-ANL-08 assert in M2?             | The per-task 30 + 20 productive-minute total for task T; the large-task assertion moves to P3. | agent recommendation, awaiting user approval |

## 4. Impact Analysis

### 4.1 Documentation edits (in apply order)

| #   | File & section                   | Edit                                                                                                                              | New/changed IDs |
| --- | -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| 1   | `docs/features/analytics.md` §10 | AC-ANL-08: keep the task-T total for M2 and state that the large-task total is verified in P3 once the planner owns the grouping. | AC-ANL-08       |
| 2   | `docs/ROADMAP.md` M2-05 row      | Keep "AC-ANL-01…07 pass; AC-ANL-08 per-task clause" and add the P3 large-task clause to the planner WP.                           | —               |
| 3   | `docs/features/analytics.md` §11 | Note that the large-task analytics test is added with the planner.                                                                | —               |

### 4.2 Code & roadmap impact

| Area                                          | Impact                                                                  |
| --------------------------------------------- | ----------------------------------------------------------------------- |
| Implemented WPs affected (from PROJECT_STATE) | M2-05: per-task analytics and `largeTasks: []` remain as implemented.   |
| New / changed WPs in ROADMAP                  | P3 planner WP must add large-task grouping and the AC-ANL-08 assertion. |
| Database / API breaking?                      | No: `largeTasks` is already part of the response shape, empty until P3. |
| New dependencies / ADR needed?                | None.                                                                   |

### 4.3 Risks & open points

- Deferring keeps the M2 contract honest instead of inventing a P3 model early (AGENTS §0.3).
- If the team prefers implementing a provisional `largeTaskId` column in M2, this CR should be rejected and the schema/tasks work re-planned.

## 5. Application Log

| Commit  | Summary                                            |
| ------- | -------------------------------------------------- |
| applied | Analytics §10/§11 and ROADMAP M2-05/M9-02 updated. |

`pnpm docs:check`: passed (155 files, 0 errors)
