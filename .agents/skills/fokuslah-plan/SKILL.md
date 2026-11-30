---
name: fokuslah-plan
description: Use when the user wants a plan before any files change — produces the implementation brief and commit plan for a Fokuslah! work package or feature, read-only, ending with the open questions that need a human decision.
---

# Plan only (no edits)

**Slash:** `/fokuslah-plan <WP-id | feature>` — the text after the command is what to plan.

Read-only variant of `fokuslah-implement-wp`: produce the brief and the commit plan, change nothing.

## Steps

1. Load the `fokuslah-orient` skill and follow it, so the plan starts from real project state.
2. Read the `fokuslah-implement-wp` skill and its template `templates/brief.md` (in this repository: `.agents/skills/fokuslah-implement-wp/templates/brief.md`).
3. Fill the template for the requested item: specs, in-scope IDs, out-of-scope list, commit plan (bottom-up: shared → schemas → db → api → generated → clients → docs), and AC → test mapping to be filled later.
4. Name every dependency that is not Done and every spec gap you find.

## Constraints

- Do not create, edit, or delete files; do not run commands that change state (no `pnpm install`, no migrations, no commits).
- Reading files, `git status`, `git log`, `git diff`, and `pnpm docs:check` are allowed.
- Never invent requirements: an unanswered question goes into **Open questions**, not into the plan.

## Output

The filled brief in the template's structure, then a short list of open questions with your recommendation for each. Stop there and wait for approval before implementing.
