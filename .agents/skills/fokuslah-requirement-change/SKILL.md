---
name: fokuslah-requirement-change
description: Use when the user brings a new or changed requirement, feature idea, rule change, or answers a spec gap for Fokuslah! — analyzes impact across all docs, asks clarifying questions, and drafts a change request (CR) for approval without editing specs yet.
---

# Turn a requirement into a change request

**Slash:** `/fokuslah-change <requirement>` — The text after the command is the requirement, verbatim from the requester.

Process authority: `docs/standards/documentation.md` §4 and `docs/change-requests/README.md`. Output of this skill: a `PROPOSED` CR file. **Do not edit product/business/feature docs here** — that is `fokuslah-apply-change` after approval.

## 1. Understand

1. Copy the user's words verbatim (they go into CR §1).
2. Read `docs/product/scope.md`, `docs/product/vision.md`, `docs/business/glossary.md`, and every spec/rule the request touches (use AGENTS.md §2.2; search with grep for related glossary terms, IDs, endpoints).
3. Read `docs/ROADMAP.md` + `docs/PROJECT_STATE.md` to know which affected parts are already implemented.

## 2. Classify

- Type: `NEW_FEATURE`, `CHANGE_BEHAVIOR`, `CLARIFICATION`, `REMOVAL`, `TECH_DECISION` (the last also needs `fokuslah-adr`).
- Phase: which phase it belongs to (never pull later-phase work into the current phase without the user saying so).
- Conflicts: list every existing statement that contradicts the request (file + section + quote).

## 3. Clarify (batch your questions)

Ask the user only what you cannot resolve from the docs, all at once, each with options and a recommended option (use the question tool when available). Typical gaps: phase, naming, limits/defaults, edge cases (timezones, overlaps, deletion, offline), permissions/privacy, interaction with existing features, platform coverage (web/extension/Android), notifications, analytics impact. Record answers in CR §3.

## 4. Draft the CR

1. Next number: highest `CR-NNNN` in `docs/change-requests/` + 1.
2. Create `docs/change-requests/CR-NNNN-<slug>.md` from `_template.md`, status `PROPOSED`.
3. Fill §4.1 using the propagation checklist (`documentation.md` §4.2) — list **every** file/section to edit, in apply order (§4.1 of that doc), with the planned new/changed IDs (next free numbers; never renumber).
4. Fill §4.2: implemented WPs that become outdated, new/changed WPs (proposed ids and _Done when_), breaking API/DB effects, ADR need, new dependencies.
5. Add the CR row to `docs/change-requests/README.md` index.
6. `pnpm docs:check` must pass. Commit: `docs(docs): propose cr-NNNN <short title>` with `Refs: CR-NNNN`.

## 5. Ask for approval

Reply with a short summary: interpretation, key decisions, number of docs affected, roadmap impact, breaking effects, and the question "Approve CR-NNNN as proposed?" The user may approve, edit, or reject. Record the outcome in the CR (status + date) — the user's explicit "approve" in chat counts.
