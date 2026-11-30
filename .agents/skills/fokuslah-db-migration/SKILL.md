---
name: fokuslah-db-migration
description: Use when adding or changing Fokuslah! database tables, columns, enums, indexes, constraints, or seeds with Drizzle — safe schema-as-code changes with generated, reviewed migrations.
---

# Change the database schema

Authority: `docs/architecture/database.md`, `docs/standards/database.md`, ADR 0003.

## 0. Check first

- The entity/field must exist in `docs/business/domain-model.md` and the table in `architecture/database.md` §3. If not → `fokuslah-requirement-change`.
- Destructive change (drop/rename column or table, narrowing type, removing enum value, deleting data, editing a merged migration) → **stop and ask**; plan expand → migrate → contract across releases.

## 1. Implement (one table/change per commit, migration included in the same commit)

1. Enum values: tuple in `packages/shared/src/enums/` (separate `feat(shared)` commit) → `pgEnum` in `packages/db/src/enums.ts`.
2. Edit `packages/db/src/schema/<area>.ts` using `_columns.ts` helpers (`id`, `createdAt`, `updatedAt`), camelCase TS names (snake_case via casing), explicit `onDelete`, FK indexes, named constraints (`<table>_<cols>_uq|_idx|_chk`), `relations()`; JSON columns typed with `.$type<>()` from `@fokuslah/schemas`.
3. `pnpm db:generate --name <snake_case_description>`; **read the generated SQL**: correct types, defaults, constraint names, no accidental drops. Hand-written SQL (exclusion constraints, extensions, data backfills) only via `drizzle-kit generate --custom` migrations and approved by the edit permission prompt.
4. `docker compose up -d && pnpm db:migrate` on the local DB, then `pnpm db:migrate:test`.
5. Seeds: update idempotent seeders if reference data changes; run `pnpm db:seed` twice to prove idempotency.
6. Commit `feat(db): add <table/column>` (schema + migration + seed together).

## 2. Verify

`pnpm --filter @fokuslah/db typecheck`, API e2e tests touching the table, and a fresh database run: drop the local test DB only (never the dev DB without approval) and `pnpm db:migrate:test` from zero.
