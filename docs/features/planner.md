# Feature: AI Planner — Large Tasks

| Phase | Domain keys                                         | Depends on                                              | Rules                                                                                                                                                 |
| ----- | --------------------------------------------------- | ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| P3    | `large-tasks` (+ `ai` infra, `calendar` scheduling) | tasks, calendar, focus-sessions, notifications, storage | BR-PLN-_, BR-AI-_, BR-CAL-_, BR-TLS-03, BR-DATA-_, [architecture/ai.md](../architecture/ai.md), [architecture/storage.md](../architecture/storage.md) |

## 1. Purpose

Users submit a large piece of work (e.g. "OOP Assignment 1" with the assignment brief as PDF/MD). Fokuslah! finds or suggests the deadline, the AI breaks the work into small measurable items, and the deterministic scheduler spreads those items across the whole period up to the deadline as task blocks in the calendar — re-balancing as reality changes.

## 2. Scope

**In:** large task CRUD; document upload (PDF, DOCX, MD, TXT) with encrypted storage and text extraction; AI analysis (deadline detection with evidence, topics, item breakdown with estimates); deadline suggestion; review (edit items, confirm deadline); accept & schedule; rebalance (automatic and manual); progress; deadline reminders; start sessions from scheduled blocks; quotas.
**Out:** chat assistant, AI answering assignment questions or generating solutions, external calendar sync, sharing large tasks with others.

## 3. User Flows

1. **New large task** (`/planner/new`): title, type, description, importance (1–5), start date (default today), optional deadline (date + time), optional topics and constraints, files (drag & drop). "Analyze" → `DRAFT` → `ANALYZING` (progress via `ai-job:updated`).
2. **Review** (`/planner/[id]` in `REVIEW`):
   - **Deadline card:** shows the deadline and its source — "You entered", "Found in _brief.pdf_: '…submit by 14 Dec 2026, 23:59…'", or "Suggested: 20 Dec (fits 18 h of work into your free time with a buffer)". Edit or **Confirm**.
   - **Items list:** ordered items with estimate and priority; edit, reorder (drag), delete, add, "Re-analyze".
   - **Preview:** after confirming the deadline, a dry-run schedule preview (`POST …/schedule/preview`) shows blocks per day on a mini week strip, total vs capacity, and warnings (e.g. `OVERLOADED` with "Move deadline to 22 Dec" / "Add availability" links).
   - **Accept & schedule** → items become `TODO`, blocks created, status `SCHEDULED`, user lands on the calendar week view.
3. **Planner home** (`/planner`): cards per large task: deadline countdown, progress bar (items done), focus time vs estimate, on-track/behind badge, next block, warnings.
4. **Execution:** user starts sessions from blocks (calendar or dashboard "Today's plan"); finishing items updates progress; misses trigger rebalance (BR-PLN-10).
5. **Adjust:** change deadline, add items, edit estimates, lock/unlock blocks in the calendar, "Rebalance now", archive or mark complete.

## 4. Functional Requirements

| ID        | Requirement                                                                                                                                                                                                                                                                                                                                        |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FR-PLN-01 | Large tasks: max 30 not-archived per user. Deleting one deletes its documents (files too), `DRAFT` items, and future `AUTO` blocks; accepted items remain as normal tasks with `largeTaskId = null`.                                                                                                                                               |
| FR-PLN-02 | Documents: max 10 per large task, 10 MB each, 200 MB total per user; MIME sniffed from content and must be `application/pdf`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document`, `text/markdown`, or `text/plain`. Stored via `StorageService` (encrypted, UUID name).                                                     |
| FR-PLN-03 | Extraction job (`DOCUMENT_EXTRACTION`) per document on upload: PDF via `unpdf`, DOCX via `mammoth`, text as-is; normalized UTF-8; truncated to 200,000 chars; saved as encrypted `EXTRACTED_TEXT`. Scanned PDFs without text → `UNSUPPORTED` (user is told to paste text into the description). Analysis waits for pending extractions (max 60 s). |
| FR-PLN-04 | Analysis job per BR-PLN-01 with quota `LARGE_TASK_ANALYSIS`; on success apply BR-PLN-02/03 and notify `LARGE_TASK_ANALYZED`; on failure status `ANALYSIS_FAILED`, notify `LARGE_TASK_ANALYSIS_FAILED`, allow retry.                                                                                                                                |
| FR-PLN-05 | Suggested deadline and schedule preview use the same pure scheduler as real scheduling (no writes for preview).                                                                                                                                                                                                                                    |
| FR-PLN-06 | Accept & schedule per BR-PLN-04…08 in one transaction (items accepted, blocks inserted, `scheduleSummary` stored), then emit `calendar:updated` and `large-task:updated`.                                                                                                                                                                          |
| FR-PLN-07 | Rebalance per BR-PLN-09/10 in the `rebalance` job (queue `scheduling`), idempotent; manual trigger `POST /large-tasks/rebalance`.                                                                                                                                                                                                                  |
| FR-PLN-08 | Completion/archiving per BR-PLN-11; deadline passed per BR-PLN-13.                                                                                                                                                                                                                                                                                 |
| FR-PLN-09 | Items of a large task appear in the normal to-do list grouped under the large task (filter "Large task"), ordered by `orderInLargeTask`.                                                                                                                                                                                                           |
| FR-PLN-10 | Starting a session from an AUTO block works exactly like a USER block (calendar.md); the session category defaults to the large task's `sessionCategory`; intended activity per BR-SES-19.                                                                                                                                                         |
| FR-PLN-11 | Prompts follow architecture/ai.md §4 (delimited untrusted content, no PII). The model never produces calendar times.                                                                                                                                                                                                                               |
| FR-PLN-12 | Deadline reminders (`DEADLINE_APPROACHING`) 3 days and 1 day before.                                                                                                                                                                                                                                                                               |

## 5. Data

`LargeTask`, `LargeTaskDocument`, `StoredObject`, `Task` (`largeTaskId`, `orderInLargeTask`, `source = AI`, `DRAFT`), `TaskBlock` (`source = AUTO`), `AiJob`, `AiUsage`, `UserPreferences.planning` — [domain-model.md §8](../business/domain-model.md#8-ai-planner-phase-3).

## 6. API

| Method & path                            | Request                                                                                        | Response                                                                         | Errors                                                                                        |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `GET /large-tasks`                       | `status?`                                                                                      | `LargeTaskSummary[]` (with progress)                                             | —                                                                                             |
| `POST /large-tasks`                      | `CreateLargeTaskSchema`                                                                        | `201 LargeTask`                                                                  | `LARGE_TASK_LIMIT`                                                                            |
| `GET /large-tasks/:id`                   | —                                                                                              | `LargeTaskDetailSchema` (task, documents, items incl. drafts, progress, summary) | `LARGE_TASK_NOT_FOUND`                                                                        |
| `PATCH /large-tasks/:id`                 | `UpdateLargeTaskSchema` (fields, `deadlineAt` → source `USER` + unconfirmed, `status: ARCHIVED | COMPLETED`)                                                                      | `LargeTask`                                                                                   | `LARGE_TASK_NOT_FOUND`, `LARGE_TASK_INVALID_STATE` |
| `DELETE /large-tasks/:id`                | —                                                                                              | `204`                                                                            | `LARGE_TASK_NOT_FOUND`                                                                        |
| `POST /large-tasks/:id/documents`        | multipart `file`                                                                               | `201 LargeTaskDocument`                                                          | `DOCUMENT_TYPE_UNSUPPORTED`, `DOCUMENT_TOO_LARGE`, `STORAGE_QUOTA_EXCEEDED`, `DOCUMENT_LIMIT` |
| `GET /large-task-documents/:id/download` | —                                                                                              | file stream                                                                      | `DOCUMENT_NOT_FOUND`                                                                          |
| `DELETE /large-task-documents/:id`       | —                                                                                              | `204`                                                                            | `DOCUMENT_NOT_FOUND`                                                                          |
| `POST /large-tasks/:id/analyze`          | —                                                                                              | `202 AiJob`                                                                      | `AI_QUOTA_EXCEEDED`, `AI_JOB_ALREADY_RUNNING`, `LARGE_TASK_INVALID_STATE`                     |
| `POST /large-tasks/:id/deadline/confirm` | `{ deadlineAt }`                                                                               | `LargeTask`                                                                      | `LARGE_TASK_DEADLINE_IN_PAST`                                                                 |
| `POST /large-tasks/:id/items`            | `CreateLargeTaskItemSchema` (title, estimate, priority, order)                                 | `201 Task`                                                                       | —                                                                                             |
| `PUT /large-tasks/:id/items/order`       | `{ taskIds: uuid[] }`                                                                          | `Task[]`                                                                         | `TASK_NOT_FOUND`                                                                              |
| `POST /large-tasks/:id/schedule/preview` | `{ acceptTaskIds: uuid[] }`                                                                    | `SchedulePreviewSchema` (blocks, perDay, summary)                                | `LARGE_TASK_DEADLINE_UNCONFIRMED`                                                             |
| `POST /large-tasks/:id/schedule`         | `{ acceptTaskIds: uuid[] }`                                                                    | `LargeTaskDetailSchema`                                                          | `LARGE_TASK_DEADLINE_UNCONFIRMED`, `LARGE_TASK_NO_ITEMS`                                      |
| `POST /large-tasks/rebalance`            | —                                                                                              | `202`                                                                            | `RATE_LIMITED`                                                                                |
| `GET /ai-jobs/:id`                       | —                                                                                              | `AiJob`                                                                          | `AI_JOB_NOT_FOUND`                                                                            |
| `GET /ai/quota`                          | —                                                                                              | `{ feature, used, limit }[]`                                                     | —                                                                                             |

Item edits (title, estimate, priority, status) use the normal `PATCH /tasks/:id`.

## 7. Realtime Events

`ai-job:updated` `{ jobId, type, status, largeTaskId, errorCode? }`; `large-task:updated` `{ largeTaskId }`; `calendar:updated` (calendar.md).

## 8. UI

Routes: `/planner`, `/planner/new`, `/planner/[id]`. Dashboard widget "Today's plan" (today's task blocks with Start buttons). The calendar shows AUTO blocks in the large task's color with a lock icon when locked; deadlines as markers in all views.

## 9. Platform Notes

Android P5: planner list/detail, review & accept (no document upload; documents view-only), start session from block.

## 10. Acceptance Criteria

| ID        | Criterion                                                                                                                                                                                                                      |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| AC-PLN-01 | Uploading a 12 MB PDF → `DOCUMENT_TOO_LARGE`; a renamed executable `.pdf` → `DOCUMENT_TYPE_UNSUPPORTED`.                                                                                                                       |
| AC-PLN-02 | Files on disk are named by UUID only, unreadable as plaintext, and removed on delete.                                                                                                                                          |
| AC-PLN-03 | Mock analysis finding "due 14 December 2026 23:59" with confidence 0.9 sets `EXTRACTED` with the quote; nothing is scheduled before confirmation.                                                                              |
| AC-PLN-04 | With no deadline found and 600 min of items, free capacity 120 min/day from tomorrow, the suggested deadline is the first day where capacity in the work window ≥ 750 min (unit test with fixed calendar).                     |
| AC-PLN-05 | Scheduler spreading: 600 min over a 10-day window with equal daily capacity produces ~60 min/day (each day within ±15 min), never exceeding `maxDailyPlannedMinutes`, never outside free time, and nothing in the buffer days. |
| AC-PLN-06 | Items are allocated in order: no block of item k+1 starts before the last block of item k.                                                                                                                                     |
| AC-PLN-07 | Infeasible input stores `OVERLOADED` with correct `unscheduledMinutes` and a `suggestedDeadline`.                                                                                                                              |
| AC-PLN-08 | Rebalance after a missed block reschedules its minutes; locked blocks and blocks starting within 60 min are unchanged.                                                                                                         |
| AC-PLN-09 | Two large tasks: the earlier deadline is allocated first during rebalance.                                                                                                                                                     |
| AC-PLN-10 | Completing all items sets `COMPLETED` and cancels future blocks.                                                                                                                                                               |
| AC-PLN-11 | Invalid model JSON twice → job `FAILED` with `AI_INVALID_OUTPUT`; quota unchanged.                                                                                                                                             |
| AC-PLN-12 | A document containing prompt-injection text does not change the output schema (prompt wrapping snapshot test).                                                                                                                 |
| AC-PLN-13 | Playwright: create large task with an MD file → analyze (mock) → confirm deadline → accept → blocks appear in the week view → start session from a block.                                                                      |

## 11. Test Requirements

Unit: scheduler (spreading, ordering, buffer, overload, rebalance with multiple tasks, locked blocks) using many generated calendars; deadline suggestion; extraction normalization; prompt builders (snapshots). API e2e with `AI_PROVIDER=mock`: AC-PLN-01…11. Playwright: AC-PLN-13.
