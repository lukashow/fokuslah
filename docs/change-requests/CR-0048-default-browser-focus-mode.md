# CR-0048: Enable browser Focus Mode by default

| Field | Value |
| --- | --- |
| Status | APPLIED |
| Requested by | Project requester |
| Date | 2026-12-07 |
| Phase | P1 (M7-01, M7-03, M7-05) |
| Type | CHANGE_BEHAVIOR |
| Breaking for implemented code | No contract change; browser blocking defaults change for accounts without saved settings |

## 1. Request (verbatim)

> for this, i think just simple change, make the blocking rules, focus mode , turn it on become default setting

## 2. Interpretation

- Default **Settings → Blocking → Blocking rules → Focus Mode** to on when no saved settings exist. A saved off choice stays off, and users can still toggle the setting.
- Preserve the default **Block my distraction list** strategy. The setting does not block outside an active focus session, add domains, grant browser permissions, enable monitoring, or turn on feature flags.
- Leave Daily Accountability, Android focus and daily blocking, notification snoozing, and their defaults unchanged.

## 3. Decisions

| # | Question | Proposed decision | Decided by |
| --- | --- | --- | --- |
| 1 | Existing settings | Do not rewrite persisted rows. The new default applies to accounts without a persisted policy. | Approved by requester |
| 2 | Actual enforcement | Keep active-session, installed extension, feature flag, permissions, and unlock checks. UI, server evaluation and scheduled refresh must agree for missing policy rows. | Approved by requester |

## 4. Impact Analysis

### 4.1 Documentation edits (in apply order)

| # | File & section | Edit | New/changed IDs |
| --- | --- | --- | --- |
| 1 | [Product scope](../product/scope.md), [feature rules](../business/feature-rules.md) | Default browser Focus Mode on; keep explicit permissions and active-session safeguards. | Extend BR-ENF-01 without changing the lock condition |
| 2 | [Enforcement requirements](../features/enforcement.md), [Extension architecture](../architecture/extension.md) | Describe initial policy, saved opt-out, and behavior with flags or permissions off. | Extend existing Web enforcement acceptance coverage |
| 3 | [Roadmap](../ROADMAP.md), [Project state](../PROJECT_STATE.md), [Changelog](../CHANGELOG.md), [CR index](./README.md) | Record implementation and verification. | M7 follow-up |

### 4.2 Code & roadmap impact

| Area | Impact |
| --- | --- |
| Shared policy and API | Change the canonical missing-policy browser default. Make sure the settings endpoint and enforcement reader agree, and that refresh scheduling handles accounts with no policy row. |
| Postgres | Align the column default via a new migration only if required for newly inserted policy rows. Do not update or delete existing policy rows. |
| Web and Extension | Use the server policy rather than initializing only the checkbox. Test default-on, explicit saved-off, no active focus session, and disabled flags. |
| Android and permissions | No behavior change. Keep the existing Android flags, browser permissions, and unlocks. |

### 4.3 Risks & open points

- Existing accounts with no saved settings receive the new default. Accounts with a saved policy are unchanged.
- A checkbox-only fix could show on while enforcement still behaves as off. Verify actual extension policy and refresh behavior for missing rows before rollout.

## 5. Application Log

Applied locally in separate shared-policy, database migration, and enforcement API commits (all tagged with the CR-0048 reference). Verified with enforcement unit and HTTP integration suites and a disposable Postgres migration-preservation check. No push or deployment.
