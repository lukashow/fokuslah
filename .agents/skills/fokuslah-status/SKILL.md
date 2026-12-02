---
name: fokuslah-status
description: Use when asked for Fokuslah! project status, progress, a standup summary, or to reconcile PROJECT_STATE with reality — verifies claims against git history and checks before reporting or updating state.
---

# Report and reconcile project status

**Slash:** `/fokuslah-status [extra instructions]` — Optional text after the command narrows or extends the report.

## Steps

1. Read `docs/PROJECT_STATE.md`, `docs/ROADMAP.md`, `docs/change-requests/README.md` (open CRs), `docs/spikes/README.md`.
2. Evidence: `git log --oneline -50`, `git branch --list`, and `Refs:` trailers (`git log --grep "Refs: M" --format="%h %s %b" -100`) to see which WPs have commits.
3. For any WP marked `Done`, spot-check evidence: its _Done when_ tests exist (grep AC ids in test names). If evidence is missing, report it as a discrepancy (do not silently change status).
4. If the user asked to update state: fix discrepancies only with evidence (run the relevant tests), update Active Work, Known Issues, and the Status Log (newest first, ≤ 20 entries; move older entries unchanged to `docs/COMPLETED_TASKS.md`); commit `docs(docs): reconcile project state`.

## Report format

```markdown
**Phase / milestone:** …
**Done since <date or last log entry>:** WP list with commit counts
**In progress:** item — branch — next step — blockers
**Next up:** first eligible incomplete WP(s) in delivery order and their dependencies
**Open CRs / spikes / decisions waiting on the user:** …
**Risks / discrepancies:** …
```
