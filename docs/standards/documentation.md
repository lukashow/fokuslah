# Documentation Standards

> How documentation in this repository is written and changed. Documentation is the contract that AI agents implement, so it must be **precise, non-contradictory, and traceable**. Keywords MUST / MUST NOT / SHOULD are normative.

## 1. Ownership of Each Document Type

| Folder / file                                                                              | Contains                                                                                                    | Never contains                                     |
| ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| `docs/product/`                                                                            | Why and what (scope per phase, personas, journeys, KPIs)                                                    | Numbers/limits, APIs, tech                         |
| `docs/business/`                                                                           | Behavior: entities, rules (`BR-*`), permissions, lifecycle (`UL-*`), notification policy (`NR-*`), glossary | UI layout, endpoints, libraries                    |
| `docs/features/`                                                                           | Requirements (`FR-*`), API tables, realtime events, UI routes/states, acceptance criteria (`AC-*`)          | Restated business rules (reference `BR-*` instead) |
| `docs/adr/`                                                                                | One decision each: context, decision, consequences, alternatives                                            | Implementation detail that changes often           |
| `docs/architecture/`                                                                       | Structure, data flow, integration, environments                                                             | Product requirements                               |
| `docs/standards/`                                                                          | Conventions for code, tests, docs, security (`PRV-*`)                                                       | Feature behavior                                   |
| `docs/change-requests/`                                                                    | History of requirement changes (CR records)                                                                 | Authority — the applied docs are authoritative     |
| `docs/spikes/`                                                                             | Time-boxed investigation results                                                                            | Decisions (promote to an ADR)                      |
| `docs/ROADMAP.md`, `docs/PROJECT_STATE.md`, `docs/CHANGELOG.md`, `docs/COMPLETED_TASKS.md` | Order, status + active work, history, archived history                                                      | Requirements                                       |

## 2. Identifiers

| Prefix           | Meaning                    | Defined in                   |
| ---------------- | -------------------------- | ---------------------------- |
| `BR-<AREA>-<NN>` | Business rule              | `business/feature-rules.md`  |
| `UL-<NN>`        | User lifecycle transition  | `business/user-lifecycle.md` |
| `NR-<NN>`        | Notification delivery rule | `business/notifications.md`  |
| `PRV-<NN>`       | Privacy rule               | `standards/security.md`      |
| `FR-<CODE>-<NN>` | Functional requirement     | `features/<spec>.md`         |
| `AC-<CODE>-<NN>` | Acceptance criterion       | `features/<spec>.md`         |
| `M<n>-<NN>`      | Work package               | `ROADMAP.md`                 |
| `CR-<NNNN>`      | Change request             | `change-requests/`           |
| `SPIKE-<NNNN>`   | Spike                      | `spikes/`                    |
| `ADR <NNNN>`     | Decision record            | `adr/`                       |

Rules:

1. An ID is **defined** exactly once: as the first cell of a table row, or in a heading ending with `(ID)`.
2. IDs are **never renumbered or reused**. New IDs take the next free number in their area; to insert between existing IDs use a letter suffix (`BR-SES-20a`).
3. To retire an ID, keep the row and replace its text with `~~old text~~ **Deprecated by CR-NNNN** → see BR-…`. Do not delete it.
4. Every reference must point to a defined ID (`pnpm docs:check` enforces it).
5. Feature codes and area codes are listed in `features/README.md` §3 and `feature-rules.md`; add new codes there first.

## 3. Writing Rules (agent-friendly)

- **One fact, one place.** If a value, rule, or list already exists, link or reference it; do not restate it. Numbers live in `feature-rules.md` §13.
- **Testable language.** Requirements state observable behavior with concrete values: "returns 409 `SESSION_ALREADY_ACTIVE`", not "handles conflicts gracefully".
- **MUST / MUST NOT / SHOULD / MAY** for normative statements; no "ideally", "try to", "etc.", or "and so on" in requirements.
- **Exact names.** Use glossary terms and identifiers in backticks (`TaskBlock`, `POST /task-blocks`, `TASK_BLOCK_OVERLAP`). Add new terms to the glossary in the same change.
- **Tables over prose** for rules, fields, endpoints, and criteria.
- **No open questions inside specs.** Unresolved points go to the user (and the CR record), not into the spec as "TBD". The exception is a clearly marked `> **Open decision:**` callout that also blocks the related work package in `ROADMAP.md`.
- **Relative links** between docs; every link must resolve.
- Keep the feature spec template (`features/README.md` §3) and the ADR format (Context / Decision / Consequences / Alternatives Considered).

## 4. Change Process

| Change kind                                                               | Process                                                                                  | Approval                                    |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------- |
| Typo, broken link, formatting, clarifying wording without behavior change | Edit directly, `docs(docs): …` commit                                                    | None                                        |
| New or changed requirement, rule, limit, UI behavior, scope, phase        | Change request (`docs/change-requests/README.md`)                                        | User approves the CR before docs are edited |
| Technology or architecture decision                                       | New ADR (status in PR description) + doc updates                                         | User approves before code depends on it     |
| Implementation reveals a spec gap                                         | Ask the user; record the answer via a CR (small CRs are fine)                            | User                                        |
| WP status                                                                 | `PROJECT_STATE.md` update with evidence; archive old log entries in `COMPLETED_TASKS.md` | None                                        |

### 4.1 Edit order when applying a CR

`product/` → `business/glossary.md` → `business/*` → `features/*` → `adr/` → `architecture/*` → `standards/*` → `ROADMAP.md` → `PROJECT_STATE.md` → `CHANGELOG.md` → `AGENTS.md` (only if agent behavior/commands change) → `DEVELOPER_GUIDELINES.md` (only if the human workflow changes).

### 4.2 Propagation checklist (run for every behavior change)

- [ ] Glossary terms added/updated; deprecated terms listed in glossary §8.
- [ ] Domain model entities/fields; database inventory (`architecture/database.md` §3).
- [ ] Rules and constants (`feature-rules.md`, §13).
- [ ] Permissions matrix; notification catalog; user lifecycle.
- [ ] Feature spec: FR, API table, realtime events, UI, ACs; `features/README.md` map.
- [ ] Realtime catalog (`architecture/realtime.md` §5); jobs table (`architecture/api.md` §7); env vars (`architecture/deployment.md` §4); dependencies (`architecture/overview.md` §8).
- [ ] Roadmap WPs (new WPs or changed _Done when_); `PROJECT_STATE.md` known issues if implemented code is now outdated.
- [ ] CHANGELOG `[Unreleased]`.
- [ ] `pnpm docs:check` passes.

## 5. Verification

`pnpm docs:check` (`tools/lint/check-docs.mjs`) checks relative links, ADR references, duplicate and undefined IDs, and deprecated vocabulary. It MUST pass before any documentation commit. CI runs it on every PR.
