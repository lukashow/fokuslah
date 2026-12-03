# Database Standards (Drizzle + PostgreSQL)

> Applies to `packages/db` and all repository code. Architecture: [architecture/database.md](../architecture/database.md). Keywords MUST / MUST NOT / SHOULD are normative.

## 1. Schema Definition

- Tables live in `packages/db/src/schema/<area>.ts` (file map in architecture/database.md §2) and are re-exported from `schema/index.ts`.
- With `casing: 'snake_case'`, declare columns **without** explicit names: `userId: uuid().notNull().references(() => users.id, { onDelete: 'cascade' })`.
- Table names: plural snake_case (`focus_sessions`). TS export: camelCase plural (`focusSessions`).
- Standard columns via helpers in `schema/_columns.ts`:
  ```ts
  export const id = () => uuid().primaryKey().defaultRandom();
  export const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();
  export const updatedAt = () =>
    timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date());
  ```
- Every foreign key MUST declare `onDelete` explicitly and MUST have an index (unless it is the leading column of another index/unique constraint).
- Enum columns MUST use `pgEnum` built from `@fokuslah/shared` tuples (`src/enums.ts`). No free-text status columns.
- Use `date` for local dates, `time` for local times, `timestamp with time zone` for instants. Never store local times as instants.
- Monetary or fractional metrics: use `integer` seconds/minutes; percentages are computed, not stored (except `metrics` JSON snapshot).
- JSON columns only where listed in architecture/database.md §5, typed with `$type<>()` and validated by Zod before writing.
- Define `relations()` for every FK to enable the relational query API.

## 2. Constraints First

- Invariants that the DB can express MUST be expressed (unique, partial unique, check, FK, not null). Application validation does not replace them.
- Check constraints for numeric ranges that must never be violated (e.g. `hour between 0 and 23`, `volume between 0 and 100`).
- Name constraints and indexes explicitly: `<table>_<cols>_uq`, `<table>_<cols>_idx`, `<table>_<rule>_chk`.

## 3. Queries

- Repository-only access (backend.md §4). Always scope owned data by `userId`.
- Select only needed columns for list endpoints.
- Pagination via `limit/offset` plus `count(*)` in the same transaction; always deterministic `orderBy` (tie-breaker `id`).
- Avoid N+1: use relational queries (`db.query.x.findMany({ with: … })`) or joins.
- Bulk writes use multi-row `insert … values` with `onConflict…` for idempotency.
- Use `for('update')` row locks for state machines (focus sessions, planning projects during scheduling, rooms). Scheduling writes for one user are serialized with a Postgres advisory lock keyed by user id (`pg_advisory_xact_lock`).

## 4. Migrations

- Generated only via `pnpm db:generate --name <description>`; review the SQL before committing.
- One logical change per migration; name in snake_case (`add_hourly_stats`).
- MUST NOT edit, reorder, squash, or delete migrations that exist on `main`.
- Destructive operations (drop/rename/narrow, enum value removal, data deletion) require approval and an expand → migrate data → contract sequence across releases.
- Data backfills are written as SQL inside the migration when small, otherwise as an idempotent script in `packages/db/src/backfills/` referenced in the PR.
- After changing schema: `pnpm db:migrate` locally, run API tests, regenerate seeds if affected.

## 5. Seeds

- Seeders are idempotent (upsert by natural key) and safe to run repeatedly in any environment.
- Production-safe seeders only: admin, presets, media assets, achievements. Demo data behind `SEED_DEMO=true`.

## 6. Testing

- Integration/e2e tests use `DATABASE_URL_TEST`; migrations are applied in global setup; each test file truncates the tables it touches (`TRUNCATE … RESTART IDENTITY CASCADE`) via a helper.
- Never mock Drizzle in e2e tests; mocking repositories is allowed in service unit tests.
