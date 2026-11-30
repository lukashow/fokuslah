# OpenCode → `.agents/` migration

Record of what moved from `.opencode/` into `.agents/`, how the OpenCode-specific parts were translated, and what is still open.

**Status:** migration created 2026-11-30. `.opencode/` is **kept** (nothing deleted) until the new skills have been exercised in a real session. Both trees now carry the same procedures — treat `.agents/` as canonical from here on and avoid editing `.opencode/` except for bug fixes that must reach OpenCode users immediately.

## 1. Mapping

| OpenCode                                                    | Antigravity / `.agents`                                   | Migration                                                                                             |
| ----------------------------------------------------------- | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `.opencode/agents/*.md`                                     | `.agents/agents/*.md`                                     | Metadata converted: `mode`, `color`, and permission blocks replaced by a prose tool policy; body kept |
| `.opencode/commands/fk-*.md`                                | `.agents/skills/*/SKILL.md`                               | Folded into the skill they invoked, or rebuilt as a thin entry-point skill (table below)              |
| `.opencode/skills/*/SKILL.md`                               | `.agents/skills/*/SKILL.md`                               | Body copied; `name` converted to kebab-case (directory name); one "Slash" line added                  |
| `.opencode/skills/fokuslah-implement-wp/templates/brief.md` | `.agents/skills/fokuslah-implement-wp/templates/brief.md` | Copied                                                                                                |
| `.opencode/opencode.jsonc`                                  | `.agents/rules/fokuslah.md` + runtime settings            | Permissions translated to a guardrail table; the runtime must enforce them in its own settings        |
| Root instructions                                           | `AGENTS.md` (unchanged) + `.agents/rules/fokuslah.md`     | `AGENTS.md` stays authoritative; the rule pack restates only the non-negotiables                      |
| MCP servers                                                 | `.agents/mcp_config.json`                                 | Nothing to migrate — `opencode.jsonc` declares no MCP server                                          |

Antigravity exposes each skill as a slash command automatically, so no separate command file is needed.

## 2. Commands → skills

Fourteen OpenCode commands, no one-to-one duplication. Where a command only delegated to a skill, the command's argument handling was folded into that skill; where a command added behavior, a thin entry-point skill was created.

| OpenCode                   | Now                      | Kind                                                                                       |
| -------------------------- | ------------------------ | ------------------------------------------------------------------------------------------ |
| `/fk-start [focus]`        | `/fokuslah-start`        | New thin skill → loads `fokuslah-orient`, preloads `git status`/`branch`/`log`             |
| `/fk-resume [item]`        | `/fokuslah-start <item>` | Folded into `fokuslah-start` + `fokuslah-orient` (they already handle Active Work)         |
| `/fk-plan <WP>`            | `/fokuslah-plan`         | New thin skill → `fokuslah-orient` + `fokuslah-implement-wp/templates/brief.md`, read-only |
| `/fk-implement [WP]`       | `/fokuslah-implement`    | New thin skill → resolves the default WP, then `fokuslah-implement-wp`                     |
| `/fk-change <requirement>` | `/fokuslah-change`       | Folded into `fokuslah-requirement-change`                                                  |
| `/fk-apply <CR>`           | `/fokuslah-apply-change` | Folded into `fokuslah-apply-change` (+ "stop if not APPROVED")                             |
| `/fk-adr <decision>`       | `/fokuslah-adr`          | Folded into `fokuslah-adr`                                                                 |
| `/fk-fix <bug>`            | `/fokuslah-fix`          | Folded into `fokuslah-bugfix`                                                              |
| `/fk-review [range]`       | `/fokuslah-review`       | Folded into `fokuslah-review` + delegates to the `fokuslah-reviewer` agent                 |
| `/fk-audit-docs [scope]`   | `/fokuslah-audit-docs`   | Folded into `fokuslah-docs-audit` + delegates to the `fokuslah-docs-auditor` agent         |
| `/fk-handoff [notes]`      | `/fokuslah-handoff`      | Folded into `fokuslah-handoff`                                                             |
| `/fk-status`               | `/fokuslah-status`       | Folded into `fokuslah-status`                                                              |
| `/fk-spike <question>`     | `/fokuslah-spike`        | Folded into `fokuslah-spike`                                                               |
| `/fk-release <version>`    | `/fokuslah-release`      | New thin skill → `fokuslah-release-prep`                                                   |

Kept from OpenCode without a wrapper: `fokuslah-commit`, `fokuslah-android-feature`, `fokuslah-api-change`, `fokuslah-db-migration`, `fokuslah-extension-feature`, `fokuslah-web-feature` — they had no command and their `description` is the discovery trigger.

Skills whose preferred slash differs from their directory state the alias in a "Slash" line at the top of the body (`fokuslah-requirement-change` → `/fokuslah-change`, `fokuslah-docs-audit` → `/fokuslah-audit-docs`, `fokuslah-bugfix` → `/fokuslah-fix`). The directory name and `name:` field stay identical, as Antigravity expects, and no two skills claim the same slash.

## 3. What was translated, not copied

| OpenCode feature                                         | Handling                                                                                                                                          |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mode: subagent` / `mode: all`                           | Described in the agent body; the runtime decides how the agent is launched                                                                        |
| `color`                                                  | Dropped (no equivalent)                                                                                                                           |
| `permissions:` blocks                                    | Converted to a "## Tools" prose list plus the guardrail table in `rules/fokuslah.md`; **must be re-created in the runtime's permission settings** |
| Inline shell preloading (`` !`git log …` `` in commands) | Replaced by an explicit "run this first" step in the skill                                                                                        |
| `agent:` / `subagent: true` in command frontmatter       | Replaced by "delegate to `<agent>` when the runtime supports subagents, otherwise follow the skill read-only"                                     |

## 4. Follow-ups (need a human)

1. **Remove `.opencode/`** once the Antigravity workflow has been tested (`/fokuslah-start`, `/fokuslah-review`, `/fokuslah-adr`, `/fokuslah-implement`). Deleting it is a deliberate, separate change; the duplication is the only maintainability cost of this migration.
2. **Set runtime permissions** to match `rules/fokuslah.md` §Guardrails (generated files and `.env` read-only, no `git push`/`tag`/publish, destructive git and Docker commands ask first).
3. **Update the docs' config paths** (`AGENTS.md` §3, `DEVELOPER_GUIDELINES.md` §2.3 and §8 currently name `.opencode/` only). Done in this change for references and the repo map; the historical changelog entries stay as written.
4. **Add `mcp_config.json`** only if an MCP server is actually adopted — none is declared today.
