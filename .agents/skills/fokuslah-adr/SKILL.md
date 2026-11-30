---
name: fokuslah-adr
description: Use when a Fokuslah! technical or architectural decision is needed or changes — new library, infrastructure, pattern, or replacing an earlier decision — to draft an ADR, get approval, and propagate it through the docs.
---

# Write an Architecture Decision Record

**Slash:** `/fokuslah-adr <decision>` — The text after the command is the decision that needs an ADR.

## When an ADR is required

New dependency outside `architecture/overview.md` §8, new infrastructure/service, new cross-cutting pattern, changing or reversing an existing ADR, major version upgrade of a pinned technology (overview §7). Small library choices inside an approved area do not need one.

## Steps

1. Read existing ADRs (`docs/adr/`) and the affected architecture docs. Never silently contradict an ADR; a change creates a **new** ADR that states which ADR it supersedes.
2. Research options (web search allowed for current versions/compatibility); prefer the option with the smallest footprint that satisfies the requirement and the fixed stack.
3. Create `docs/adr/<NNNN>-<kebab-title>.md` (next number) in the existing format:
   ```markdown
   # ADR NNNN: <Title>

   ## Context

   ## Decision

   ## Consequences

   ## Alternatives Considered
   ```
   Add "Supersedes ADR XXXX" in Context when applicable; in the old ADR add a final line `> Superseded by ADR NNNN.` (the only allowed edit to an old ADR).
4. Present it to the user for approval with the trade-offs in 5 lines. Do not let code depend on it before approval.
5. After approval, propagate: `architecture/overview.md` §6 (decision table), §7 (versions) and §8 (dependencies) as applicable; the affected architecture/standards docs; `AGENTS.md` if agent rules change (forbidden imports, commands); `CHANGELOG.md`.
6. `pnpm docs:check`; commit each file per `fokuslah-commit` with `Refs: ADR NNNN` (plus the WP/CR that triggered it).
