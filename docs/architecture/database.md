# Database Architecture

> **Authority:** Physical database design: technology, schema organization, table inventory, indexes, migrations, seeds. Logical entities and invariants: [business/domain-model.md](../business/domain-model.md). Coding rules: [standards/database.md](../standards/database.md). Decision: [ADR 0003](../adr/0003-drizzle.md).

## 1. Technology

| Item         | Value                                                                                                                                       |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Database     | PostgreSQL 16 (Docker `postgres:16-alpine`)                                                                                                 |
| Driver       | `postgres` (postgres.js)                                                                                                                    |
| ORM          | Drizzle ORM with `casing: 'snake_case'` in both `drizzle()` and `drizzle.config.ts`                                                         |
| Migrations   | `drizzle-kit generate` (SQL files committed in `packages/db/src/migrations/`) + `drizzle-kit migrate`                                       |
| Primary keys | `uuid` with `defaultRandom()` (UUID v4)                                                                                                     |
| Timestamps   | `timestamp with time zone` for instants, `date` for local dates, `time` for local times                                                     |
| Extensions   | `btree_gist` (exclusion constraint on `task_blocks`), created in the first migration. `citext` is **not** used (emails normalized in code). |

## 2. Package Layout (`packages/db`)

```text
packages/db/
├── drizzle.config.ts            # schema: ./src/schema/index.ts, out: ./src/migrations, casing snake_case
├── src/
│   ├── index.ts                 # export * from './schema'; export { createDb, type Database } from './client'
│   ├── client.ts                # createDb(url): { db, close } — no module-level connection
│   ├── enums.ts                 # pgEnum definitions built from @fokuslah/shared tuples
│   ├── schema/
│   │   ├── index.ts             # re-exports all tables and relations
│   │   ├── users.ts             # users, user_preferences, productivity_goals, goal_achievements
│   │   ├── auth.ts              # auth_sessions, auth_session_rotations, user_action_tokens
│   │   ├── audit-logs.ts
│   │   ├── focus-sessions.ts    # focus_sessions, focus_session_events, focus_session_tasks, distraction_events, screen_checks
│   │   ├── stats.ts             # daily_stats, hourly_stats
│   │   ├── monitoring.ts        # calibration_profiles, distraction_targets
│   │   ├── devices.ts           # pairing_codes, devices
│   │   ├── tools.ts             # tasks, habits, habit_check_ins, hydration_logs, media_assets
│   │   ├── calendar.ts          # calendar_events, availability_windows, fixed_blocks, flexible_blocks, flexible_placements, task_blocks
│   │   ├── notifications.ts     # notifications, push_subscriptions
│   │   ├── presets.ts           # presets
│   │   ├── enforcement.ts       # enforcement_settings, web_allowlist_entries, android_app_rules, enforcement_overrides (P2)
│   │   ├── storage.ts           # stored_objects, data_exports
│   │   ├── ai.ts                # ai_jobs, ai_usage (P1 usage)
│   │   ├── planner.ts           # large_tasks, large_task_documents (P3)
│   │   └── social.ts            # study_rooms, room_participants, achievements, user_achievements, focus_streaks, leaderboard_entries (P4)
│   ├── migrations/              # generated SQL + meta (never edited by hand after merge)
│   └── seeds/
│       ├── index.ts             # runs all seeders idempotently
│       ├── admin.ts, presets.ts, media-assets.ts, achievements.ts
│       └── dev/                 # optional demo data, only when SEED_DEMO=true
```

The scaffold files `sessions.ts`, `teams.ts`, `projects.ts` are **removed**; `sessions` becomes `auth_sessions` in `auth.ts`.

## 3. Table Inventory

| Table                    | Phase | Owner FK (`on delete`)                                                                                                              | Key constraints & indexes                                                                                                                                                                                                                              |
| ------------------------ | ----- | ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `users`                  | P1    | —                                                                                                                                   | unique(`email`); index(`status`, `deletion_requested_at`)                                                                                                                                                                                              |
| `user_preferences`       | P1    | `user_id` PK/FK cascade                                                                                                             | jsonb columns validated in code                                                                                                                                                                                                                        |
| `productivity_goals`     | P1    | `user_id` cascade                                                                                                                   | unique(`user_id`, `period`)                                                                                                                                                                                                                            |
| `goal_achievements`      | P1    | `user_id` cascade                                                                                                                   | unique(`user_id`, `period`, `period_start`)                                                                                                                                                                                                            |
| `auth_sessions`          | P1    | `user_id` cascade                                                                                                                   | unique(`refresh_token_hash`); index(`user_id`), index(`family_id`)                                                                                                                                                                                     |
| `auth_session_rotations` | P1    | `auth_session_id` cascade                                                                                                           | unique(`token_hash`); index(`created_at`)                                                                                                                                                                                                              |
| `user_action_tokens`     | P1    | `user_id` cascade                                                                                                                   | unique(`token_hash`); index(`user_id`, `purpose`)                                                                                                                                                                                                      |
| `audit_logs`             | P1    | `user_id` set null                                                                                                                  | index(`user_id`, `created_at`), index(`action`, `created_at`)                                                                                                                                                                                          |
| `focus_sessions`         | P1    | `user_id` cascade; `current_task_id` set null; `task_block_id` set null; `calibration_profile_id` set null; `room_id` set null (P4) | **partial unique(`user_id`) where `status = 'ACTIVE'`**; index(`user_id`, `local_date`); index(`status`, `last_heartbeat_at`)                                                                                                                          |
| `focus_session_events`   | P1    | `session_id` cascade                                                                                                                | index(`session_id`, `occurred_at`); index(`occurred_at`) for retention                                                                                                                                                                                 |
| `focus_session_tasks`    | P1    | `session_id` cascade; `task_id` set null                                                                                            | unique(`session_id`, `task_id`); index(`task_id`)                                                                                                                                                                                                      |
| `distraction_events`     | P1    | `session_id` cascade, `user_id` cascade                                                                                             | PK client uuid; index(`session_id`, `started_at`); index(`user_id`, `started_at`)                                                                                                                                                                      |
| `screen_checks`          | P1    | `session_id` cascade, `user_id` cascade                                                                                             | index(`session_id`, `checked_at`)                                                                                                                                                                                                                      |
| `daily_stats`            | P1    | `user_id` cascade                                                                                                                   | unique(`user_id`, `local_date`)                                                                                                                                                                                                                        |
| `hourly_stats`           | P1    | `user_id` cascade                                                                                                                   | unique(`user_id`, `local_date`, `hour`)                                                                                                                                                                                                                |
| `calibration_profiles`   | P1    | `user_id` cascade                                                                                                                   | unique(`user_id`, `name`); partial unique(`user_id`) where `is_default`                                                                                                                                                                                |
| `distraction_targets`    | P1    | `user_id` cascade; `preset_id` set null                                                                                             | unique(`user_id`, `type`, `value`)                                                                                                                                                                                                                     |
| `pairing_codes`          | P1    | `user_id` cascade                                                                                                                   | unique(`code_hash`); index(`expires_at`)                                                                                                                                                                                                               |
| `devices`                | P2    | `user_id` cascade; `auth_session_id` set null                                                                                       | unique(`user_id`, `installation_id`)                                                                                                                                                                                                                   |
| `tasks`                  | P1    | `user_id` cascade; `large_task_id` set null (P3); `created_in_session_id` set null                                                  | index(`user_id`, `status`, `sort_order`); index(`user_id`, `due_date`); index(`large_task_id`, `order_in_large_task`)                                                                                                                                  |
| `calendar_events`        | P1    | `user_id` cascade                                                                                                                   | index(`user_id`, `starts_at`)                                                                                                                                                                                                                          |
| `availability_windows`   | P1    | `user_id` cascade                                                                                                                   | index(`user_id`, `weekday`)                                                                                                                                                                                                                            |
| `fixed_blocks`           | P1    | `user_id` cascade                                                                                                                   | index(`user_id`); `weekdays` stored as `weekday[]` (pg enum array)                                                                                                                                                                                     |
| `flexible_blocks`        | P1    | `user_id` cascade                                                                                                                   | index(`user_id`, `is_active`)                                                                                                                                                                                                                          |
| `flexible_placements`    | P1    | `flexible_block_id` cascade, `user_id` cascade                                                                                      | unique(`flexible_block_id`, `week_start`, `occurrence`); index(`user_id`, `starts_at`)                                                                                                                                                                 |
| `task_blocks`            | P1    | `task_id` cascade, `user_id` cascade; `focus_session_id` set null                                                                   | index(`user_id`, `starts_at`); index(`task_id`, `status`); exclusion constraint (btree_gist) preventing overlapping `PLANNED` blocks per user: `EXCLUDE USING gist (user_id WITH =, tstzrange(starts_at, ends_at) WITH &&) WHERE (status = 'PLANNED')` |
| `habits`                 | P1    | `user_id` cascade                                                                                                                   | index(`user_id`)                                                                                                                                                                                                                                       |
| `habit_check_ins`        | P1    | `habit_id` cascade                                                                                                                  | unique(`habit_id`, `local_date`)                                                                                                                                                                                                                       |
| `hydration_logs`         | P1    | `user_id` cascade                                                                                                                   | index(`user_id`, `local_date`)                                                                                                                                                                                                                         |
| `media_assets`           | P1    | —                                                                                                                                   | index(`kind`, `is_active`, `sort_order`)                                                                                                                                                                                                               |
| `notifications`          | P1    | `user_id` cascade                                                                                                                   | partial unique(`user_id`, `dedupe_key`) where not null; index(`user_id`, `read_at`, `created_at`)                                                                                                                                                      |
| `push_subscriptions`     | P1    | `user_id` cascade                                                                                                                   | unique(`endpoint`)                                                                                                                                                                                                                                     |
| `presets`                | P1    | —                                                                                                                                   | unique(`key`); index(`kind`, `is_active`)                                                                                                                                                                                                              |
| `ai_usage`               | P1    | `user_id` cascade                                                                                                                   | unique(`user_id`, `local_date`, `feature`)                                                                                                                                                                                                             |
| `stored_objects`         | P1    | `user_id` cascade                                                                                                                   | index(`user_id`); index(`deleted_at`)                                                                                                                                                                                                                  |
| `data_exports`           | P1    | `user_id` cascade; `stored_object_id` set null                                                                                      | index(`user_id`, `created_at`)                                                                                                                                                                                                                         |
| `enforcement_settings`   | P2    | `user_id` PK/FK cascade                                                                                                             | —                                                                                                                                                                                                                                                      |
| `web_allowlist_entries`  | P2    | `user_id` cascade                                                                                                                   | unique(`user_id`, `domain`)                                                                                                                                                                                                                            |
| `android_app_rules`      | P2    | `user_id` cascade                                                                                                                   | unique(`user_id`, `package_name`)                                                                                                                                                                                                                      |
| `enforcement_overrides`  | P2    | `user_id` cascade                                                                                                                   | index(`user_id`, `started_at`)                                                                                                                                                                                                                         |
| `large_tasks`            | P3    | `user_id` cascade                                                                                                                   | index(`user_id`, `status`, `deadline_at`)                                                                                                                                                                                                              |
| `large_task_documents`   | P3    | `large_task_id` cascade, `user_id` cascade                                                                                          | index(`large_task_id`)                                                                                                                                                                                                                                 |
| `ai_jobs`                | P3    | `user_id` cascade                                                                                                                   | index(`user_id`, `created_at`), index(`status`)                                                                                                                                                                                                        |
| `study_rooms`            | P4    | `host_user_id` set null                                                                                                             | index(`status`, `visibility`)                                                                                                                                                                                                                          |
| `room_participants`      | P4    | `room_id` cascade, `user_id` cascade                                                                                                | partial unique(`user_id`) where `left_at is null`                                                                                                                                                                                                      |
| `achievements`           | P4    | —                                                                                                                                   | PK `key`                                                                                                                                                                                                                                               |
| `user_achievements`      | P4    | `user_id` cascade                                                                                                                   | unique(`user_id`, `achievement_key`)                                                                                                                                                                                                                   |
| `focus_streaks`          | P4    | `user_id` PK/FK cascade                                                                                                             | —                                                                                                                                                                                                                                                      |
| `leaderboard_entries`    | P4    | `user_id` cascade; `room_id` cascade                                                                                                | unique(`scope`, `room_id`, `metric`, `period`, `period_key`, `user_id`); index(`scope`, `metric`, `period`, `period_key`, `rank`)                                                                                                                      |

Every table has `id` (except PK-by-FK and `achievements`), `created_at`; mutable tables also have `updated_at` (`$onUpdate(() => new Date())`). Append-only tables (`*_events`, `audit_logs`, `screen_checks`, `goal_achievements`, `hydration_logs`, `user_achievements`, `enforcement_overrides`) have no `updated_at`.

## 4. Enums

PostgreSQL enums are created with `pgEnum('<snake_name>', TUPLE)` in `src/enums.ts`, where `TUPLE` is imported from `@fokuslah/shared` (e.g. `SESSION_STATUSES = ['ACTIVE','COMPLETED','ABORTED'] as const`). Adding a value = add to the tuple → `pnpm db:generate` → migration `ALTER TYPE … ADD VALUE`. Removing/renaming enum values requires approval (destructive).

## 5. JSON Columns

Allowed only for: `user_preferences.*settings` objects, `focus_sessions.timer_config/monitoring_config/metrics`, `focus_session_events.payload`, `calibration_profiles.*_bounds/hand_samples`, `audit_logs.details`, `notifications.params`, `ai_jobs.input`, `large_tasks.schedule_summary`, `large_tasks.deadline_evidence`, `study_rooms.timer_state`. Each has a Zod schema in `@fokuslah/schemas`; typed in Drizzle with `.$type<z.infer<typeof Schema>>()`; validated on write.

## 6. Transactions & Concurrency

- Use `db.transaction()` for multi-row invariants (session commands, registration, goal achievement creation, preset application).
- Session commands lock the session row (`.for('update')`).
- Use unique constraints + `onConflictDoNothing/DoUpdate` for idempotency (distraction events, achievements, notifications dedupe, daily stats).

## 7. Migrations Workflow

1. Edit schema files in `packages/db/src/schema/`.
2. `pnpm db:generate --name <snake_case_description>` → review the generated SQL.
3. `pnpm db:migrate` against local Docker DB; run affected tests.
4. Commit schema + migration together.
5. Never edit or delete a migration that exists on `main`. Fix forward with a new migration.
6. Destructive changes (drop/rename column/table, type narrowing, enum value removal) require explicit approval and a two-step expand/contract plan.

The scaffold has no migrations yet; the first migration is generated in Milestone M0 from the corrected schema.

## 8. Seeds

`pnpm db:seed` runs `packages/db/src/seeds/index.ts`: admin (from env), presets, media assets, achievements — all idempotent upserts by natural key. Demo data only with `SEED_DEMO=true` and never in production.

## 9. Environments

| Env        | Database                                                                                                                |
| ---------- | ----------------------------------------------------------------------------------------------------------------------- |
| Local dev  | `fokuslah_db` in Docker Compose                                                                                         |
| Tests      | `fokuslah_test` (created by `scripts/test-db.ts`; migrated in Vitest global setup; tables truncated between test files) |
| Production | Postgres container on the VPS with a persistent volume and nightly `pg_dump` backups (deployment.md)                    |
