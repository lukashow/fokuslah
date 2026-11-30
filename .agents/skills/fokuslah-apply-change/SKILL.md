---
name: fokuslah-apply-change
description: Use to apply an APPROVED Fokuslah! change request (CR) to the documentation — edits every listed doc in the mandated order with small commits, keeps IDs stable, updates roadmap/state/changelog, and marks the CR APPLIED.
---

# Apply an approved change request

**Slash:** `/fokuslah-apply-change <CR-id>` — The text after the command is the change request to apply. If its status is not APPROVED, stop and report what is needed.

Preconditions: the CR file exists and its status is `APPROVED` (or the user approved it explicitly in this session — then set it to `APPROVED` first). Otherwise stop and run `fokuslah-requirement-change`.

## Steps

1. Branch: if on `main`/`master`, `git switch -c docs/cr-NNNN-<slug>`.
2. Re-read the CR §3–§4 and each target doc section fresh (they may have changed since the CR was drafted). If a planned edit no longer fits, update the CR and tell the user before continuing.
3. Apply edits **in the CR's order** (= `docs/standards/documentation.md` §4.1). For each file (or tightly related group):
   - Follow the writing rules in `documentation.md` §3 (one fact one place, testable language, exact names, tables).
   - New IDs: next free number in the area; inserted rules use letter suffixes; retired IDs are struck through and marked `**Deprecated by CR-NNNN**` — never deleted or renumbered.
   - New terms → glossary; deprecated terms → glossary §8.
   - Run `pnpm docs:check`; commit with `fokuslah-commit` (`docs(docs): …`, `Refs: CR-NNNN`). One commit per file or per inseparable group.
4. Roadmap: add/adjust WPs as listed in CR §4.2 (new WP ids get the next free number in the milestone; do not renumber existing WPs unless the CR explicitly approved it). If implemented code is now outdated, add a Known Issue in `PROJECT_STATE.md` pointing to the WP that will fix it.
5. `CHANGELOG.md` `[Unreleased]`: one line per user-visible change, ending with `(CR-NNNN)`.
6. Agent behavior changes (new commands, workflows, forbidden patterns) → update `AGENTS.md`; human workflow changes → `DEVELOPER_GUIDELINES.md`; skill changes → `.agents/skills/` (mirror in `.opencode/skills/` while both runtimes are kept).
7. Fill CR §5 (commits) and the `pnpm docs:check` result; set status `APPLIED`; update the CR index row. Commit.
8. Run the `fokuslah-docs-audit` skill (or launch the `fokuslah-docs-auditor` subagent) on the touched files and fix findings.
9. Report: files changed, new/deprecated IDs, roadmap changes, follow-up WPs, and anything the user must decide.
