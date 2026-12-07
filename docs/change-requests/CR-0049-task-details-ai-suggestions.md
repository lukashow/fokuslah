# CR-0049: Use task details in Web AI suggestions

| Field | Value |
| --- | --- |
| Status | APPLIED |
| Requested by | Project requester |
| Date | 2026-12-07 |
| Phase | P1 (M2-02, M2-03, M2-04) |
| Type | CHANGE_BEHAVIOR |
| Breaking for implemented code | No; optional request field, unchanged response and existing task storage |

## 1. Request (verbatim)

> ok so we have a ai generatefeature for "fill it for me" and pic2, so the idea is we can let user to enter task detail (pic 1) optionally, and then in pic 2 , when user select the task and click generate for me, the ai not only read the task title, but also read the task detail inside.
>
> While using these ai features, adjust the effort level to high, and show generating... when still waiting response from the ai model. (Dont adjust to high for the screening system, thats another stuff)

## 2. Interpretation

- Add an optional **Task details** field beneath Title in Web Add task. Reuse existing task notes storage and the existing 5,000-character limit; blank is equivalent to no notes.
- **Fill it for me** uses the current title and optional unsaved details to suggest priority and estimate. It does not create the task or alter its details.
- **Generate for me** reads the title and saved details of each selected, open, owner-scoped task, in selection order. Existing title-only tasks still work. Draft output remains editable; generation never starts a session automatically.
- Show the localized **Generating…** label and expose a pending status while either request is in flight. Disable repeat submission, restore the action after completion or failure, and preserve the form on failure. Ignore a stale response if its task context has since changed.
- Request high reasoning effort only for these two operations. Keep screen screening, task picking, task planning, and session summaries unchanged.

## 3. Decisions

| # | Question | Proposed decision | Decided by |
| --- | --- | --- | --- |
| 1 | Where do task details live? | Use existing task notes, not a new DB column. Only the Web Add task UI is in scope. | Agent recommendation |
| 2 | When are details sent to AI? | Only on the two explicit AI actions, with brief disclosure; use the server provider and only relevant task inputs. Separate and bound untrusted text as data; never log it. | Agent recommendation |
| 3 | What if a configured model does not support high? | Verify the provider/model setting during implementation. Do not send unsupported options or silently switch the model. Preserve the configured default on unsupported providers and document the limitation. | Agent recommendation |

## 4. Impact Analysis

### 4.1 Documentation edits (in apply order)

| # | File and section | Edit |
| --- | --- | --- |
| 1 | [Feature rules](../business/feature-rules.md) §3, §7, and §10 | Record selected-owner task inputs, optional note handling and the two-operation boundary for high effort. |
| 2 | [Productivity tools](../features/productivity-tools.md) task CRUD and acceptance criteria | Extend task notes UI and document the optional notes field on the existing task-fill operation and its pending state. |
| 3 | [Focus sessions](../features/focus-sessions.md) setup and acceptance criteria | Document ordered, owner-saved notes as inputs to draft generation; retain manual setup and retry. |
| 4 | [AI architecture](../architecture/ai.md) JSON generation and data minimization | Document per-operation effort and bounded notes; preserve screening settings and existing privacy rules. |
| 5 | [Roadmap](../ROADMAP.md), [Project state](../PROJECT_STATE.md), and [Changelog](../CHANGELOG.md) | Record the M2 follow-up, verification and visible change. |

### 4.2 Code & roadmap impact

| Area | Impact |
| --- | --- |
| M2-02, M2-03, M2-04 | Extend existing task-fill and session-draft flows. No phase or flag changes. |
| Database and API | No migration. Add an optional bounded notes input to the existing task-fill schema and regenerate contracts and SDKs. Session draft still accepts task IDs; it reads notes on the server. |
| Dependencies and ADR | No new dependency or model change proposed. Use an operation-specific override within the existing AI provider. |
| Acceptance | Test omitted and supplied notes, ordered owner-scoped task notes, independent screening request settings, pending labels and duplicate-click prevention, and recovery from provider failure. Use mock provider coverage and verify high-effort settings for the actual configured model before rollout. |

### 4.3 Risks & open points

- High effort can increase latency and token use. Keep existing timeouts, quotas and error handling; show the pending state throughout the request.
- Task notes may contain private text. Send only bounded data when explicitly requested; no raw notes field in screening prompts and no task notes in logs or telemetry. If the user chooses screen screening, its existing intended-activity input may include the editable session draft they reviewed.
- The current task-fill request passes only the title; the session draft maps titles, priorities and due dates, but omits notes. Both buttons already have a pending state; task fill currently labels it **Filling…**.

## 5. Application Log

Approved by the project requester on 2026-12-07. Implemented locally (see commits with `Refs: CR-0049`). Local verification includes the two AI service suites, on-wire effort isolation with a mocked transport, task and session HTTP suites against disposable services, and Web component tests. No live provider call, push, or deployment.
