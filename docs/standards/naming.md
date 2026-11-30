# Naming Conventions

> One naming scheme across the monorepo. Vocabulary MUST come from [business/glossary.md](../business/glossary.md).

## 1. Files & Folders

| Item         | Convention                                                                                                                       | Example                                                     |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| TS/TSX files | kebab-case                                                                                                                       | `focus-session.service.ts`, `goal-ring.tsx`                 |
| Folders      | kebab-case; domain folders use the **domain key**                                                                                | `features/focus-sessions/`, `modules/attention-monitoring/` |
| NestJS files | `<key>.<role>.ts` with role ∈ module, controller, service, repository, processor, gateway, guard, decorator, filter, interceptor | `tasks.controller.ts`                                       |
| Schema files | `<entity>.schema.ts`                                                                                                             | `focus-session.schema.ts`                                   |
| Tests        | `*.test.ts(x)` unit; `<key>.e2e.ts` API e2e; `<feature>.spec.ts` Playwright                                                      |                                                             |
| Kotlin files | PascalCase matching the main class                                                                                               | `FocusTimerService.kt`                                      |
| Migrations   | generated prefix + snake_case name                                                                                               | `0003_add_hourly_stats.sql`                                 |

## 2. Code Identifiers (TypeScript)

| Item                                         | Convention                                    | Example                                         |
| -------------------------------------------- | --------------------------------------------- | ----------------------------------------------- |
| Variables, functions                         | camelCase                                     | `computeSessionMetrics`                         |
| React components, classes, types, interfaces | PascalCase                                    | `GoalRing`, `TasksService`, `FocusSessionState` |
| Interfaces                                   | No `I` prefix                                 | `AiProvider` (not `IAiProvider`)                |
| Hooks                                        | `use` + PascalCase, file `use-<name>.ts`      | `useActiveFocusSession`                         |
| Zustand stores                               | `use<Name>Store`                              | `useAmbienceStore`                              |
| Constants                                    | UPPER_SNAKE_CASE                              | `SESSION_HEARTBEAT_SECONDS`                     |
| Enum value tuples                            | UPPER_SNAKE plural + `as const`               | `SESSION_STATUSES`                              |
| Enum types                                   | PascalCase singular                           | `SessionStatus`                                 |
| Enum values                                  | UPPER_SNAKE                                   | `AUTO_PAUSED`                                   |
| TS `enum` keyword                            | **Forbidden** — use `as const` tuples/objects |                                                 |
| Booleans                                     | `is/has/can/should` prefix                    | `isMonitored`, `hadOverride`                    |

## 3. Zod Schemas & Types

| Item                       | Pattern                                        | Example                       |
| -------------------------- | ---------------------------------------------- | ----------------------------- |
| Resource (response) schema | `<Entity>Schema` → type `<Entity>`             | `TaskSchema` → `Task`         |
| Create input               | `Create<Entity>Schema` → `Create<Entity>Input` | `CreateTaskSchema`            |
| Update input               | `Update<Entity>Schema` → `Update<Entity>Input` | `UpdateTaskSchema`            |
| Command input              | `<Verb><Entity>Schema` → `<Verb><Entity>Input` | `StartFocusSessionSchema`     |
| List query                 | `<Entity>ListQuerySchema`                      | `TaskListQuerySchema`         |
| Realtime payload           | `<Domain><Action>EventSchema`                  | `SessionHeartbeatEventSchema` |
| Nest DTO class             | `<SchemaNameWithoutSchema>Dto`                 | `CreateTaskDto`               |

The scaffold suffix `Dto` on Zod-inferred types (`UserDto`) is replaced by the patterns above.

## 4. API & Realtime

| Item                       | Convention                                                | Example                                     |
| -------------------------- | --------------------------------------------------------- | ------------------------------------------- |
| REST paths                 | plural kebab-case nouns; verbs only for commands          | `/focus-sessions/:id/pause`                 |
| JSON fields, query params  | camelCase                                                 | `phasePlannedSeconds`                       |
| `operationId`              | `<domainKeyCamel>_<action>`                               | `focusSessions_pause`                       |
| Error codes                | `<DOMAIN>_<REASON>` UPPER_SNAKE (generic ones unprefixed) | `SESSION_ALREADY_ACTIVE`                    |
| Socket events              | `<domain>:<action>` kebab-case                            | `enforcement:state`                         |
| Domain events (in-process) | `<domain>.<past-tense>`                                   | `focus-session.ended`                       |
| Queue names / job names    | kebab-case                                                | queue `maintenance`, job `session-watchdog` |

## 5. Database

| Item                       | Convention                                               | Example                    |
| -------------------------- | -------------------------------------------------------- | -------------------------- |
| Tables                     | plural snake_case                                        | `distraction_events`       |
| Columns                    | snake_case (generated from camelCase via Drizzle casing) | `started_at`               |
| FKs                        | `<singular>_id`                                          | `session_id`               |
| Indexes / uniques / checks | `<table>_<cols>_idx` / `_uq` / `_chk`                    | `tasks_user_id_status_idx` |
| PG enums                   | snake_case singular                                      | `session_status`           |

## 6. Web Routes & i18n

| Item               | Convention                                                              | Example                                               |
| ------------------ | ----------------------------------------------------------------------- | ----------------------------------------------------- |
| Routes             | kebab-case, plural for collections                                      | `/settings/calibration`, `/focus/session/[sessionId]` |
| Dynamic segments   | camelCase in brackets                                                   | `[sessionId]`                                         |
| Route constants    | `APP_ROUTES.<UPPER_SNAKE>` in `packages/shared/src/constants/routes.ts` | `APP_ROUTES.FOCUS_SESSION(id)`                        |
| i18n keys          | `<featureCamel>.<section>.<key>` camelCase segments                     | `focusSessions.active.pauseButton`                    |
| Error translations | `errors.<ERROR_CODE>`                                                   | `errors.SESSION_ALREADY_ACTIVE`                       |
| `data-testid`      | kebab-case `<feature>-<element>`                                        | `session-pause-button`                                |

## 7. Environment Variables

UPPER_SNAKE_CASE. Web public: `NEXT_PUBLIC_*`. Extension: `WXT_*`. Feature flags: `FEATURE_<NAME>` (API) / `NEXT_PUBLIC_FEATURE_<NAME>` (web).

## 8. Kotlin / Android

Packages lowercase without separators: `com.stuckqueuevalley.fokuslah.ui.focussessions`. Classes PascalCase; composables PascalCase nouns (`SessionTimer`); ViewModels `<Screen>ViewModel`; repositories `<Domain>Repository` (interface) + `<Domain>RepositoryImpl`; string resources snake_case `focus_sessions_pause_button`.

## 9. Git

Branches: `<type>/<short-kebab-description>` with `type` from commit types (`feat/focus-session-timer`). Commits: [commit-conventions.md](./commit-conventions.md).
