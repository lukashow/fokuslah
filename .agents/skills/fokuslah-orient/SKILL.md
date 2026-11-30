---
name: fokuslah-orient
description: Use at the start of any new Fokuslah! session (or when context was lost) to load project state, find the active or next work package, and report readiness before doing work.
---

# Orient in the Fokuslah! repository

**Slash:** `/fokuslah-orient [focus]` — optional text narrows the orientation. To begin or resume a session, use `/fokuslah-start`, which collects git state first and then runs this skill.

Goal: understand where the project is **without editing anything**, then report.

## Steps

1. Read, in order: `AGENTS.md` (already in context), `docs/PROJECT_STATE.md` (summary, WP table, **Active Work**, known issues), `docs/ROADMAP.md` (phase table + the current milestone), `docs/business/glossary.md` (skim §1–4).
2. Run `git status --short`, `git branch --show-current`, `git log --oneline -15`.
3. Determine the work item:
   - If the user named a WP/CR/bug, use it.
   - Else if `PROJECT_STATE.md` → Active Work has an entry for the current branch, that is the item to resume.
   - Else the first eligible WP in roadmap delivery order not `Done` in `PROJECT_STATE.md`.
4. Open the item's spec(s) from AGENTS.md §2.2 and list the IDs (`BR-*`, `FR-*`, `AC-*`) it covers.
5. Check for blockers: open decisions in the spec, unmet dependencies (earlier WPs not done), uncommitted changes that are not yours.

## Report (reply in this exact structure)

```markdown
**Branch / state:** <branch>, <clean | N uncommitted files>, last commit <subject>
**Phase / milestone:** P<n> / M<n> (from PROJECT_STATE)
**Work item:** <WP id + title> — <new | resuming (next step: …)>
**Specs & rules:** <files> — <IDs>
**Blockers / questions:** <none | list>
**Proposed next action:** <one sentence>
```

Do not start implementing in this skill; wait for the user or continue with the skill matching the task (`fokuslah-implement-wp`, `fokuslah-requirement-change`, `fokuslah-bugfix`, …).
