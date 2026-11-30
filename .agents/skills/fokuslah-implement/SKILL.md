---
name: fokuslah-implement
description: Use to implement a Fokuslah! roadmap work package or a specified feature end to end — resolves which work package to do, then runs the full implement-work-package procedure with small verified commits.
---

# Implement a work package (entry point)

**Slash:** `/fokuslah-implement [WP-id | feature]` — with no argument, use the first eligible work package in roadmap delivery order that is not Done in `docs/PROJECT_STATE.md`.

Thin entry point over `fokuslah-implement-wp`; that skill holds the procedure and this one only resolves the target.

## Steps

1. Resolve the work item:
   - If the argument names a WP or feature, use it.
   - Otherwise read the WP table in `docs/PROJECT_STATE.md` and pick the first eligible WP in roadmap delivery order that is not `Done`; confirm it with the user if it is not the obvious next one.
2. Read the item's row in `docs/ROADMAP.md` and the specs listed in `AGENTS.md` §2.2.
3. Load the `fokuslah-implement-wp` skill and follow it exactly: brief, commit plan, small verified commits, self-review, `PROJECT_STATE.md` + `CHANGELOG.md` update, report.
4. Respect phase and approval limits: no later-phase features, no unapproved dependencies, no doc-only behavior changes without a change request (`AGENTS.md` §8.2).
