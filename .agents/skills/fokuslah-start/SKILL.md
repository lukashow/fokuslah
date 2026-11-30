---
name: fokuslah-start
description: Use to begin a Fokuslah! session (or resume one after a handoff or lost context) — loads project state, finds the active or next work package, and reports readiness before any work starts.
---

# Start or resume a session

**Slash:** `/fokuslah-start [focus | WP/CR/bug id]` — optional text names what to focus on or which recorded item to resume.

This is a thin entry point: it collects the current state, then hands over to the `fokuslah-orient` skill. Do not edit files, commit, or start implementing in this step.

## 1. Collect state (read-only)

Run and keep the output:

```bash
git status --short && git branch --show-current && git log --oneline -10
```

If the user named an item to resume, also read that entry in the **Active Work** table of `docs/PROJECT_STATE.md`.

## 2. Hand over

Load the `fokuslah-orient` skill and follow it. Use the output above as its "run `git status`" step, and the named item (if any) as the work item instead of the default selection.

## 3. Report

Reply in the orient skill's report structure. End by proposing exactly one next action and wait for confirmation when the action changes files, the database, or the workflow state.
