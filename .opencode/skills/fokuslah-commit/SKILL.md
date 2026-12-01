---
name: Fokuslah Commit
description: Use every time you are about to create a git commit in Fokuslah! — splits work into the smallest coherent unit, runs scoped checks, stages exact paths, and writes a conventional commit message with a Refs trailer.
---

# Create one small, correct commit

Rules: AGENTS.md §9 and `docs/standards/commit-conventions.md`. Never push, tag, or amend commits you did not just create.

## Steps

1. **Inspect:** `git status --short` and `git diff --stat`. Identify the single unit to commit (one schema, one DTO, one repository method + test, one endpoint, one component, regenerated artifacts, one doc update…). If the diff contains more than one unit, commit them one at a time.
2. **Never mix** in one commit: feature + refactor, logic + formatting, generated + hand-written files, unrelated workspaces. Generated artifacts (`packages/contracts/openapi.json`, `packages/sdk/typescript/src/generated/**`, `ic_tabler_*.xml`) get their own `chore(...)` commit.
3. **Forbidden content:** `.env*` (except `.env.example`), `fokuslah-data/`, build outputs (`dist`, `.next`, `.output`, `build`), secrets, large binaries not intended as assets. Abort and fix if any is staged.
4. **Checks before committing** (only for affected packages):
   - `pnpm --filter <pkg> lint` and `pnpm --filter <pkg> typecheck`
   - unit tests for the touched code: `pnpm --filter <pkg> test -- <path-or-pattern>`
   - docs touched → `pnpm docs:check`
     Do not commit if any fails (a test proven failing before a fix is not committed on its own — commit test + fix together).
5. **Stage exact paths:** `git add <path> <path>` (no interactive `-p`, no `git add .` unless the whole diff is the unit).
6. **Message:**
   - Subject: `<type>(<scope>): <imperative lowercase subject>` ≤ 72 chars, no period. Types: `feat fix docs style refactor perf test build ci chore revert`. Scopes: `web api extension android schemas db shared contracts sdk ui config docs ci repo guidelines` (comma-separate when inseparable).
   - Body (optional for trivial commits): why, not what; bullet points for multiple points.
   - Trailer: `Refs: <WP id | CR-NNNN | issue #>`.
   - Command: `git commit -m "<subject>" -m "<body>" -m "Refs: M2-03"` (omit the body `-m` if none).
   - Breaking change: `!` after the scope and a `BREAKING CHANGE:` line in the body (requires prior approval, AGENTS.md §8.2).
7. **Verify:** `git log -1 --stat` — the commit contains only the intended files; size guideline < ~150 changed lines excluding generated/lockfile/migration SQL. If larger and splittable, `git reset --soft HEAD~1` (your own just-created commit only) and split.

## Examples

```text
feat(schemas): add create task block schema
feat(api): add task block overlap check to calendar repository
feat(api): add POST /task-blocks endpoint
chore(contracts,sdk): regenerate openapi and sdk types
fix(web): keep timer in sync after tab becomes visible
docs(docs): add calendar flexible block rules
```
