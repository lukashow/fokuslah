# Developer Guidelines — Working with AI Agents on Fokuslah!

> **Audience:** humans on the Stuck Queue Valley team who direct AI coding agents (OpenCode).
> **Agents read [`AGENTS.md`](AGENTS.md)**; this file tells **you** how to drive them: which command to use, what to give the agent, where to review, and when to say yes or no.

---

## 1. The Model in One Page

```text
        You (decide)                         Agent (execute)                      Repository (truth)
 ┌────────────────────────┐        ┌──────────────────────────────┐         ┌──────────────────────────┐
 │ new idea / requirement │──/fk-change──▶ CR draft + questions ───────────▶│ docs/change-requests/    │
 │ approve CR             │──/fk-apply───▶ edits docs, roadmap WPs ────────▶│ docs/** (specs, rules)   │
 │ pick / approve WP      │──/fk-implement▶ brief → plan → small commits ──▶│ code + tests + state     │
 │ review & merge         │◀─/fk-review── reviewer subagent findings        │ git history (Refs: …)    │
 └────────────────────────┘        └──────────────────────────────┘         └──────────────────────────┘
```

Three rules make this work:

1. **Docs are the contract.** Agents implement exactly what `docs/` says. If you want different behavior, change the docs first (through a change request), then implement. Never ask an agent to "just make it work like X" in code only.
2. **Humans decide, agents execute.** You approve change requests, ADRs, breaking changes, dependencies, merges, and releases (the full list is AGENTS.md §8.2). Agents do the rest autonomously.
3. **Small, verifiable steps.** One work package (WP) per session and branch, many tiny commits, every claim backed by a command that was actually run.

---

## 2. Setup (once)

### 2.1 Repository

1. The repository currently has **no commits**. Make the initial commit yourself, and use `master` as the trunk:
   ```bash
   git branch -m master
   git add -A && git commit -m "chore(repo): initial scaffold and documentation"
   ```
   (Delete `AGENTS-draft.md` first if you no longer need it.)
2. Create the remote and push `master` yourself. Agents never push.
3. Protect `master` on the remote: require PRs and green CI; use **Rebase and merge** or **Create a merge commit**, never **Squash** (squashing destroys the small-commit history the agents produce).

### 2.2 Tools

- Node 22+, pnpm (version from root `package.json`), Docker, Git; JDK 17 + Android SDK for Android work.
- **OpenCode** (`.opencode/`) and **Google Antigravity** (`.agents/`). Both load automatically from the repo root (no restart needed after edits). `.agents/` is canonical; `.opencode/` is the legacy mirror kept until the migration is verified — see `.agents/MIGRATION.md`.

### 2.3 What the agent system consists of

| Path                                            | What it is                                                                                                        |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `AGENTS.md`                                     | Rules every agent receives automatically                                                                          |
| `DEVELOPER_GUIDELINES.md`                       | This guide (for humans; agents read it only when maintaining workflows)                                           |
| `.agents/skills/fokuslah-*/SKILL.md`            | Step-by-step procedures; each is slash-invokable (`/fokuslah-*`)                                                  |
| `.agents/agents/`                               | `fokuslah-docs` (docs-only writer), `fokuslah-reviewer` and `fokuslah-docs-auditor` (read-only)                   |
| `.agents/rules/fokuslah.md`                     | Condensed non-negotiables for runtimes that load a rule directory (`AGENTS.md` stays authoritative)               |
| `.agents/MIGRATION.md`                          | OpenCode → Antigravity mapping and remaining follow-ups                                                           |
| `.opencode/opencode.jsonc`                      | OpenCode guardrails: generated files and `.env` not editable, no `git push`/`tag`, destructive commands ask first |
| `.opencode/commands/fk-*.md`                    | Legacy OpenCode slash commands (`/fk-start`, `/fk-implement`, …), §3                                              |
| `.opencode/skills/`, `.opencode/agents/`        | Legacy mirror of `.agents/skills/` and `.agents/agents/`                                                          |
| `docs/standards/documentation.md`               | How docs are written and changed (IDs, CR process)                                                                |
| `docs/change-requests/`, `docs/spikes/`         | Records of requirement changes and investigations                                                                 |
| `docs/PROJECT_STATE.md`                         | What is built, what is in progress (Active Work), known issues                                                    |
| `tools/lint/check-docs.mjs` (`pnpm docs:check`) | Documentation consistency checker                                                                                 |

---

## 3. Command Cheat Sheet

| You want to…                                 | Run                                       | Agent                            | You then…                                   |
| -------------------------------------------- | ----------------------------------------- | -------------------------------- | ------------------------------------------- |
| Start any session                            | `/fk-start [focus]`                       | build                            | Confirm the work item it proposes           |
| See a plan before anything changes           | `/fk-plan M2-03`                          | plan (read-only)                 | Answer open questions, then `/fk-implement` |
| Implement a roadmap work package             | `/fk-implement M2-03`                     | build                            | Answer questions; review at the end         |
| Add a brand-new feature or change behavior   | `/fk-change <your words>`                 | fokuslah-docs                    | Answer questions, approve the CR            |
| Apply an approved requirement change to docs | `/fk-apply CR-0004`                       | fokuslah-docs                    | Review the doc diff                         |
| Fix a bug                                    | `/fk-fix <description or failing output>` | build                            | Review the regression test + fix            |
| Get an independent review                    | `/fk-review [range or WP]`                | fokuslah-reviewer (subagent)     | Decide on findings                          |
| Check docs consistency                       | `/fk-audit-docs [scope]`                  | fokuslah-docs-auditor (subagent) | Approve fixes                               |
| Record a technical decision                  | `/fk-adr <decision>`                      | fokuslah-docs                    | Approve or reject the ADR                   |
| Investigate feasibility                      | `/fk-spike <question + time box>`         | build                            | Decide on the recommendation                |
| Status / standup                             | `/fk-status`                              | build                            | —                                           |
| Stop mid-task                                | `/fk-handoff`                             | build                            | —                                           |
| Continue later / new session                 | `/fk-resume`                              | build                            | —                                           |
| Prepare a release                            | `/fk-release v1.0.0`                      | build                            | Tag, release, deploy yourself               |

Switch the primary agent with Tab in the TUI; commands that set `agent:` switch automatically.

**Antigravity:** the same procedures are skills, invoked directly as `/fokuslah-start`, `/fokuslah-plan`, `/fokuslah-implement`, `/fokuslah-change`, `/fokuslah-apply-change`, `/fokuslah-fix`, `/fokuslah-review`, `/fokuslah-audit-docs`, `/fokuslah-adr`, `/fokuslah-spike`, `/fokuslah-status`, `/fokuslah-handoff`, and `/fokuslah-release`; resume with `/fokuslah-start <item>`. Full mapping: `.agents/MIGRATION.md`.

---

## 4. Session Hygiene

- **One session = one work item** (one WP, CR, bug, or spike). Long multi-WP sessions lose context and produce worse work.
- **One branch per work item.** Agents create it (`feat/m2-03-…`, `fix/…`, `docs/cr-0004-…`, `spike/…`). Start from an up-to-date `main`.
- **Always start with `/fk-start`** (or `/fk-resume`). It loads state and proves the agent understood where things are.
- **Before the context fills up** (long sessions, many large files), run `/fk-handoff`, open a new session, and run `/fk-resume`. The Active Work table in `PROJECT_STATE.md` carries everything needed.
- **Keep your own edits separate.** Don't edit files on an agent's branch while it works. If you must, commit them first and tell the agent.
- **Parallel agents:** use separate git worktrees (OpenCode can create them), one WP each, with WPs that touch different packages. Regenerated artifacts (`openapi.json`, SDK types) conflict easily, so after merging, rebase the other branch and let the agent run `pnpm generate` again.

---

## 5. Playbooks

### 5.1 Implement a work package that is already specified

Choose the first eligible incomplete WP in roadmap order, not by numeric ID: M3 and M8 share a gate before M4 + M7 (M8-03 follows M7), and M4 and M7 share a gate before M5. At v1 release preparation, verify browser packages, store readiness, Chromium integration and Firefox permission/reconnect QA; also verify the Android release AAB and Play Store disclosures (M8-04). Android blocking ships behind `FEATURE_ENFORCEMENT`, which humans enable independently of `FEATURE_BROWSER_ENFORCEMENT`.

1. `/fk-start`. Check that the proposed WP is the one you want and its dependencies are `Done`.
2. Optional, recommended for large WPs: `/fk-plan M2-03`. Read the **brief** (ACs, endpoints, tables, out-of-scope) and the **commit plan**. Answer open questions. Typical things to correct here: wrong scope, missing AC, later-phase work sneaking in.
3. `/fk-implement M2-03`. The agent works through the plan, committing small units, and asks only when a decision is material.
4. When it reports, check the report (AGENTS.md §11 template):
   - Every in-scope AC is mapped to a test that passed.
   - The verification list shows commands that **were run**, with results.
   - "Not done / limitations" is honest (e.g. Android instrumented tests not run without an emulator).
5. `/fk-review` (runs automatically inside `/fk-implement`, but running it again yourself is cheap). Ask the agent to fix BLOCKER/MAJOR findings.
6. Look yourself (§6), push the branch, open a PR, let CI run, merge (rebase or merge commit).

**Example prompts**

```text
/fk-implement M2-03
/fk-implement M5-04 — only the week view this session; day/month views next session
/fk-plan M3-03
```

### 5.2 Add a brand-new feature (not yet in the docs)

Never go straight to code. The flow is **CR → docs → roadmap → implement**.

1. `/fk-change <describe the feature in your own words>`. Include the why, who it is for, rough phase, and anything you already know (limits, platforms). Attach mockups or files through the composer if you have them.
2. The docs agent reads all related docs and asks **batched questions with recommendations**. Answer them. Prefer its recommendation unless you have a reason, but do read the options: this is where product decisions happen.
3. It writes `docs/change-requests/CR-NNNN-….md` (status `PROPOSED`) with the impact analysis: every doc section to change, new rule/AC IDs, new work packages, breaking effects. Review it, then reply "approve" (or ask for edits).
4. `/fk-apply CR-NNNN`. The agent edits docs in the mandated order, runs `pnpm docs:check`, adds WPs to the roadmap, and marks the CR `APPLIED`.
5. `/fk-audit-docs CR-NNNN` if the change was large.
6. Merge the docs branch, then implement the new WPs with §5.1.

**Example**

```text
/fk-change Users should be able to share a read-only summary of their weekly focus stats as an image to Instagram stories. Phase 4. Web first, Android later. No personal data beyond display name.
```

### 5.3 Update documentation for a changed requirement

Same as §5.2. Typical triggers: a lecturer's feedback, user testing, a rule that turned out wrong in practice.

- Say **what** should change and **why**; the agent finds every place it touches (glossary, rules, constants, entities, tables, permissions, notifications, specs, ACs, roadmap).
- If code is already implemented, the CR lists the outdated WPs, and the agent adds Known Issues plus follow-up WPs. You decide when to implement them.
- Pure clarifications that don't change behavior (typos, wording, broken links) need no CR: just ask the `fokuslah-docs` agent directly ("Fix the broken links reported by docs:check").

**Example**

```text
/fk-change Change the violation grace period default from 10 s to 15 s and allow up to 90 s. Users found 10 s too strict when reading printed notes.
```

### 5.4 Answering agent questions and spec gaps

Agents stop and ask when the docs don't answer something material. Good answers:

- Pick one option clearly ("Option B, but cap it at 30").
- If it's a real product decision, say "record this as a CR". The agent then makes a small CR so the decision isn't lost in chat.
- If you don't know yet, say "skip that part, implement the rest, and add it to Known Issues".

Never tell an agent "use your judgment" on behavior, limits, privacy, or data deletion; those belong in the docs.

### 5.5 Fix a bug

1. `/fk-fix` with: what happened, what you expected, steps, platform, screenshots/logs (attach via the composer), or just paste a failing CI log.
2. The agent first decides whether it's a **code bug** (the spec says X, code does Y) or a **spec gap** (the spec is silent or says something you now dislike). Spec gaps go through §5.3.
3. It writes a failing regression test, fixes the code, and commits test and fix together.
4. Review: the test must fail without the fix (the report includes the failure output) and must test the reported behavior, not an implementation detail.

### 5.6 Review and merge (your checklist)

Even with the reviewer subagent, skim these before merging:

- [ ] The branch contains only the stated WP/CR/bug (`git log --oneline main..HEAD`). Every commit is small with a `Refs:` trailer.
- [ ] No changes to `docs/business`, `docs/features`, or `docs/product` without a CR.
- [ ] New dependencies are on the approved list (`architecture/overview.md` §8) or have an approved ADR.
- [ ] Migrations: read the SQL. No drops or renames unless you approved them.
- [ ] Generated files changed only in `chore(contracts,sdk)` commits, and CI drift checks pass.
- [ ] UI work: try it in the browser in at least one non-English locale; check the main flow on a narrow window.
- [ ] Privacy-sensitive areas (monitoring, screen checks, logs, storage): reviewer findings resolved; `no-external-requests` test passing.
- [ ] `PROJECT_STATE.md` updated honestly; `CHANGELOG.md` has the user-visible change.

Then push, open the PR, wait for CI, and merge without squashing.

### 5.7 Technical decisions (ADRs)

Use when someone proposes a new library, service, or pattern, or an agent asks for a dependency that isn't approved.

1. `/fk-adr <decision and constraints>`. The agent researches options and drafts `docs/adr/NNNN-….md`.
2. Approve or reject. On approval it updates `architecture/overview.md` (decision table, versions, approved dependencies) and any affected docs, plus `AGENTS.md` if agent rules change.
3. Only then may code use it.

### 5.8 Spikes (unknowns before building)

Use for risky unknowns such as background-tab camera processing, Android OEM battery killers, or AI model accuracy.

```text
/fk-spike Can MediaPipe face landmarker keep ≥ 1 fps in a hidden Firefox tab on Linux? Time box: this session.
```

Prototype code stays on a `spike/…` branch and is never merged; findings land in `docs/spikes/` (and wherever the roadmap says). Follow-ups become ADRs or CRs that you approve.

### 5.9 Small chores and refactors

- Small, behavior-neutral changes inside a WP's area: ask in plain language in a `/fk-start` session ("rename X", "extract helper Y"). The agent follows AGENTS.md and commits small units.
- Larger refactors or tech-debt cleanups that span packages: write them as a CR that adds a refactor WP (so it is planned, scoped, and reviewed like a feature).
- Dependency upgrades: minor/patch is fine in a chore session; **major** upgrades need your approval (and usually an ADR note).

### 5.10 Status, pausing, resuming

- `/fk-status`: what's done (verified against git `Refs:` trailers), what's in progress, what's next, and which decisions are waiting on you.
- `/fk-handoff`: the agent commits finished units, records the exact next step in `PROJECT_STATE.md` → Active Work, and commits that.
- `/fk-resume` in a new session: continues from that record.

### 5.11 Releases

`/fk-release v1.0.0`. The agent verifies every AC and check, walks the security and privacy checklists, drafts the changelog section on a `chore/release-…` branch, and gives you the human steps. **You** merge, tag, run the release workflow, deploy per `deploy/README.md`, and enable feature flags.

---

## 6. Writing Good Prompts

Agents already know the rules; your prompt only needs **intent and boundaries**.

| Do                                                                  | Don't                                    |
| ------------------------------------------------------------------- | ---------------------------------------- |
| Name the work item: "M5-02", "CR-0007", "bug in calendar week view" | "Continue working on the app"            |
| State scope limits: "API only this session"                         | Pile three WPs into one prompt           |
| Give facts and examples: inputs, expected outputs, screenshots      | Describe UI in vague adjectives only     |
| Say what you already decided                                        | Ask the agent to guess product decisions |
| Ask for a plan first on big items (`/fk-plan`)                      | Approve a plan you didn't read           |
| Paste exact error output                                            | Paraphrase errors                        |

Templates:

```text
/fk-implement M4-03 — skip the Firefox-specific capture path for now; note it in Known Issues.

/fk-change <What> … <Why> … <Who/when (phase)> … <Known constraints> … <Out of scope> …

/fk-fix On /en/calendar week view, a fixed block "Sleep 23:30–07:00" disappears on Sunday night. Expected: it spans into Monday. Timezone Asia/Kuala_Lumpur. Screenshot attached.
```

---

## 7. When Things Go Wrong

| Symptom                                           | Do this                                                                                                                                                                                  |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Agent drifts out of scope or builds a later phase | Stop it: "Stop. Revert uncommitted changes outside <scope> and continue with step N of the plan." Re-scope with `/fk-plan`.                                                              |
| Agent claims tests pass but CI fails              | Paste the CI log into `/fk-fix`; ask it to include the exact commands it ran.                                                                                                            |
| Agent wants to hand-edit generated files          | It's blocked by the guardrails in `.opencode/opencode.jsonc` / `.agents/rules/fokuslah.md`. Tell it to change the Zod schema / registry and run `pnpm generate` / `pnpm generate:icons`. |
| Agent keeps asking trivial questions              | Point it to AGENTS.md §8.1 ("You may decide this yourself"). If a doc is genuinely unclear, fix the doc via `fokuslah-docs`.                                                             |
| Agent invents behavior not in the docs            | Treat it as a spec gap: `/fk-change` to decide it properly; make the agent revert the invented part.                                                                                     |
| Docs contradict each other                        | `/fk-audit-docs`, then fix via a CR (behavior) or a direct docs fix (wording).                                                                                                           |
| Session became slow or confused                   | `/fk-handoff`, then a new session with `/fk-resume`.                                                                                                                                     |
| Bad commit history on the branch                  | Ask the agent to fix only its own unpushed commits (`git reset --soft` and re-split). Destructive git commands always ask you first.                                                     |
| Need to undo a merged change                      | A human runs `git revert <commit>` on a branch and opens a PR; then decide whether a CR or bug fix is needed.                                                                            |
| Agent asks to add a dependency                    | Check `architecture/overview.md` §8; if it isn't there, run `/fk-adr`. Don't approve ad-hoc.                                                                                             |

---

## 8. Maintaining the Agent System

The rules, skills, and docs must stay in sync. When you change how the team works:

| Change                           | Update                                                                                                                         |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| A rule every agent must follow   | `AGENTS.md` (keep it short; link to standards for detail)                                                                      |
| A procedure for one kind of task | `.agents/skills/fokuslah-<task>/SKILL.md` (canonical; mirror it in `.opencode/skills/` while both runtimes are kept)           |
| A new entry point for humans     | `.agents/skills/fokuslah-<name>/SKILL.md` + §3 of this file (legacy: `.opencode/commands/fk-<name>.md`)                        |
| A permission/guardrail           | The runtime's settings plus `.agents/rules/fokuslah.md`; OpenCode also reads `.opencode/opencode.jsonc` (or agent frontmatter) |
| How docs are written or changed  | `docs/standards/documentation.md`                                                                                              |
| Human workflow                   | This file                                                                                                                      |

Use the `fokuslah-docs` agent for these edits ("Update the commit skill to also run …"); it is allowed to edit `AGENTS.md`, this file, `.agents/`, and `.opencode/`, but not application code. Afterwards run `/fokuslah-audit-docs` (`pnpm docs:check` also checks links inside `.agents/` and `.opencode/`).

All runtimes reload config, skills, agents, and the root `AGENTS.md` automatically; start a new session if a nested `AGENTS.md` changed.

---

## 9. Responsibilities at a Glance

| Activity                                    | Human                                        | Agent                           |
| ------------------------------------------- | -------------------------------------------- | ------------------------------- |
| Product scope, priorities, phases           | **Decides**                                  | Proposes, analyzes impact       |
| Change requests / ADRs                      | **Approves**                                 | Drafts, applies                 |
| Work package selection                      | **Assigns** (or accepts the default next WP) | Proposes next WP                |
| Implementation, tests, small commits        | Reviews                                      | **Does**                        |
| Running checks                              | Spot-checks, CI                              | **Runs and reports truthfully** |
| Code review                                 | Final review, merge                          | Reviewer subagent first pass    |
| `PROJECT_STATE` / `CHANGELOG`               | Reviews                                      | **Updates**                     |
| Push, PR, merge, tag, deploy, feature flags | **Does**                                     | Never                           |
| Secrets, production, billing, accounts      | **Owns**                                     | Never touches                   |
