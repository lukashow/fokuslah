# `.agents/` — agent configuration

Tool-neutral home for the Fokuslah! agent system: skills, specialized agents, and a rule pack. It is the format that Google Antigravity discovers automatically (`.agents/agents/`, `.agents/skills/`), and the content stays plain Markdown so other runtimes can read it too.

The project rules themselves are **not** here — they live in [`AGENTS.md`](../AGENTS.md), which every agent receives automatically.

## Layout

```text
.agents/
├── agents/                 # specialized agents (Markdown + YAML frontmatter)
│   ├── fokuslah-docs.md
│   ├── fokuslah-docs-auditor.md
│   └── fokuslah-reviewer.md
├── skills/                 # one directory per skill, each slash-invokable
│   ├── fokuslah-adr/                  → /fokuslah-adr
│   ├── fokuslah-android-feature/
│   ├── fokuslah-api-change/
│   ├── fokuslah-apply-change/
│   ├── fokuslah-bugfix/
│   ├── fokuslah-commit/
│   ├── fokuslah-db-migration/
│   ├── fokuslah-docs-audit/
│   ├── fokuslah-extension-feature/
│   ├── fokuslah-handoff/
│   ├── fokuslah-implement/            → /fokuslah-implement
│   ├── fokuslah-implement-wp/
│   │   ├── SKILL.md
│   │   └── templates/brief.md
│   ├── fokuslah-orient/               → /fokuslah-orient (session start: /fokuslah-start)
│   ├── fokuslah-plan/                 → /fokuslah-plan
│   ├── fokuslah-release/              → /fokuslah-release
│   ├── fokuslah-release-prep/
│   ├── fokuslah-requirement-change/   → /fokuslah-change
│   ├── fokuslah-review/               → /fokuslah-review
│   ├── fokuslah-spike/
│   ├── fokuslah-status/
│   └── fokuslah-web-feature/
├── rules/
│   └── fokuslah.md         # condensed non-negotiables; AGENTS.md is authoritative
└── MIGRATION.md            # OpenCode → Antigravity mapping and status
```

## Using it

- **Skills** are procedures. Invoke one by name (`/fokuslah-review`, `/fokuslah-implement M2-03`) or let the agent load it when the task matches its `description`. Keep the `description` sentence shaped as "Use when …" — that is what discovery matches on.
- **Agents** are role wrappers: `fokuslah-reviewer` and `fokuslah-docs-auditor` are read-only, `fokuslah-docs` writes documentation only. Each one loads the skill that holds the procedure.
- **Rules** are a fallback for runtimes that only read a rule directory. `AGENTS.md` is the source of truth; `rules/fokuslah.md` must never contradict it.

## Editing

*Skill:* one directory per skill, `SKILL.md` with `name` (kebab-case, identical to the directory) and `description`, then the procedure as a numbered list. Templates and references go next to `SKILL.md` and are linked relatively.

*Agent:* `agents/<name>.md` with `name` and `description`, the role in one sentence, the tool policy as a short list, then the instructions. Antigravity does not read OpenCode's permission blocks, so permissions are stated in prose; the enforcement lives in the runtime's settings.

*Rule:* change `AGENTS.md` first, then mirror only what an agent must know before reading anything else.

Before committing, run `pnpm docs:check` — it validates links, IDs, and vocabulary in this directory as well.

## Relationship to `.opencode/`

`.opencode/` is the original OpenCode setup (commands, skills, agents, guardrail permissions) and still works. `.agents/` is the migration target and carries the same content in a runtime-neutral shape, with the `/fk-*` commands folded into skills. See [`MIGRATION.md`](./MIGRATION.md) for the exact mapping, what was consolidated, and what still needs a human decision (removing the legacy directory).
