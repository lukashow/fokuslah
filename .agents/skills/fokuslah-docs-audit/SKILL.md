---
name: fokuslah-docs-audit
description: Use to audit Fokuslah! documentation for contradictions, stale references, broken links, undefined or duplicate IDs, and drift between product, business, feature, and architecture docs — after doc changes or periodically.
---

# Audit documentation consistency

**Slash:** `/fokuslah-audit-docs [scope]` — Optional text after the command scopes the audit (default: all docs, AGENTS.md, DEVELOPER_GUIDELINES.md, `.agents/`). Run `node tools/lint/check-docs.mjs` first and include its output.

## 1. Automated checks

Run `pnpm docs:check` (or `node tools/lint/check-docs.mjs`). Errors (broken links, missing ADRs, duplicate/undefined IDs) must be fixed; warnings (deprecated terms) must be fixed outside allowed files.

## 2. Semantic checks (read and compare)

For the scope given (whole repo or the files touched by a change), verify:

| #   | Check                   | How                                                                                                                                                      |
| --- | ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Scope ↔ specs           | Every feature in `product/scope.md` for a phase has a spec in `features/README.md`; no spec builds something not in scope                                |
| 2   | Glossary                | Terms used in specs exist in `glossary.md`; no §8 forbidden terms                                                                                        |
| 3   | Domain model ↔ database | Every entity/field in `domain-model.md` has a table/column in `architecture/database.md` §3 and vice versa                                               |
| 4   | Rules ↔ constants       | Every number in `feature-rules.md` rules exists in §13; no constants unused                                                                              |
| 5   | Specs ↔ rules           | FRs reference BR IDs instead of restating them; no contradictory numbers                                                                                 |
| 6   | API tables              | Paths follow `architecture/api.md` §3; every error code used is plausible and unique in meaning; realtime events listed in `architecture/realtime.md` §5 |
| 7   | Jobs                    | Every scheduled behavior in rules has a job in `architecture/api.md` §7                                                                                  |
| 8   | Notifications           | Every notification mentioned in specs exists in `business/notifications.md` §2                                                                           |
| 9   | Permissions             | New owned entities appear in `business/permissions.md` §4                                                                                                |
| 10  | Roadmap                 | Every AC is referenced by exactly one WP _Done when_; WPs reference existing specs                                                                       |
| 11  | ADRs                    | Decisions in architecture docs are backed by an ADR; `architecture/overview.md` §6 table complete                                                        |
| 12  | Dependencies            | Libraries named in docs are in `architecture/overview.md` §8                                                                                             |
| 13  | AGENTS / skills         | Commands, paths, and skill names referenced in `AGENTS.md`, `DEVELOPER_GUIDELINES.md`, `.agents/**` (and `.opencode/**` while kept) exist                |

## 3. Report

List findings ordered by severity:

- `BLOCKER` — contradiction that would make an implementer build the wrong thing.
- `MAJOR` — missing propagation (e.g. entity without table, AC without WP).
- `MINOR` — wording, style, missing link.
  Each finding: file:line, quote, problem, proposed fix. Fix MINOR issues directly (`docs(docs): fix …`) when you are allowed to edit; propose BLOCKER/MAJOR fixes through `fokuslah-requirement-change` if they change behavior.
