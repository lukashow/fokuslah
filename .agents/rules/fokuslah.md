# Fokuslah! rules

Runtime rule pack for agents that load `.agents/rules/` instead of (or in addition to) the root instructions file.

**The authoritative text is [AGENTS.md](../../AGENTS.md).** This file restates only the rules that must never be broken, so an agent that sees just this file still behaves safely. If the two ever disagree, `AGENTS.md` wins and this file is the bug.

## Precedence

1. The user's explicit instruction for the current task (it cannot override security rules or approvals).
2. `docs/product/scope.md` — is it in the product, and in which phase.
3. `docs/business/*` — behavior, invariants, calculations, limits.
4. `docs/features/*` — functional requirements, API surface, UI, acceptance criteria.
5. `docs/adr/*` → `docs/architecture/*` → `docs/standards/*`.
6. Existing code proves nothing. Never copy it as a requirement.

When a higher level is silent or two same-level sources conflict, stop and ask.

## Non-negotiables

1. **Read before writing.** `docs/PROJECT_STATE.md`, the relevant feature spec, and the rules it references come first. Never invent requirements, rules, or APIs.
2. **Stay in phase.** Implement only the assigned work package or the first eligible incomplete one in roadmap delivery order. No later-phase features.
3. **One source of truth.** Zod schemas in `@fokuslah/schemas`, enums/limits/error codes in `@fokuslah/shared`, tables in `@fokuslah/db`, business rules in `docs/business/feature-rules.md`. Never duplicate them.
4. **Generated means generated.** Never hand-edit `packages/contracts/openapi.json`, `packages/sdk/typescript/src/generated/**`, Kotlin SDK sources, or `ic_tabler_*.xml`. Change the source, run the generator.
5. **Authorization on the server, scoped by owner.** Every repository query on user data filters by `userId`; another user's resource is a 404.
6. **Privacy is product-critical.** No camera data leaves the device, screen frames are never stored or logged, clients make no third-party requests (fonts, icons, CDNs, analytics).
7. **Approved stack only.** Dependencies come from `docs/architecture/overview.md` §8; anything else needs an approval decision first.
8. **Small commits.** One smallest coherent unit per commit, conventional message, `Refs:` trailer. Never push, never tag, never deploy.
9. **Verify for real.** Run the checks; never report a check as passed unless it ran and passed.
10. **Ask, don't guess,** when a decision affects behavior, security, data, or architecture and the docs do not answer it.
11. **Leave the trail.** Update `docs/PROJECT_STATE.md` (status, Active Work) and `docs/CHANGELOG.md` when status or user-visible behavior changes.
12. **Requirements change through change requests.** Behavior in `docs/product`, `docs/business`, and `docs/features` changes only via an approved CR in `docs/change-requests/`, never silently in code.
13. **Code rules.** No `any`, no non-null `!` outside tests, no `@ts-ignore`, no TypeScript `enum`; use the injected `Clock` instead of `Date.now()`; thresholds from `limits.ts`; UI strings only through next-intl keys in `en`, `ms`, and `zh-CN`.

## Guardrails

Mechanically enforced by the OpenCode config and by agent frontmatter where the runtime supports it. Treat them as rules even when your runtime does not enforce them.

| Target                                                                                                                                               | Policy                                                                |
| ---------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `packages/contracts/openapi.json`, `packages/sdk/typescript/src/generated/*`, `apps/android/app/src/main/res/drawable/ic_tabler_*`, `pnpm-lock.yaml` | Do not edit — change the source and regenerate                        |
| `packages/db/src/migrations/*`                                                                                                                       | Ask before editing (custom migrations only)                           |
| `*.env`, `*.env.*`, `fokuslah-data/*`                                                                                                                | Do not read or edit (`*.env.example`, `*.env.*.example` are editable) |
| `git push`, `git tag`, `npm publish`, `pnpm publish`                                                                                                 | Never                                                                 |
| `git reset --hard`, `git clean`, `git rebase`, `git commit --amend`, `git branch -D`, `git checkout --`, `git restore`                               | Ask first                                                             |
| `docker compose down`, `docker volume rm`, `rm -rf`, `dropdb`                                                                                        | Ask first                                                             |

## Where things are

| Path                              | Contains                                          |
| --------------------------------- | ------------------------------------------------- |
| `AGENTS.md`                       | Full project rules, doc map, commands, workflows  |
| `DEVELOPER_GUIDELINES.md`         | Human playbooks for driving agents                |
| `.agents/skills/*/SKILL.md`       | Procedures; each is slash-invokable               |
| `.agents/agents/*.md`             | Specialized agents (reviewer, docs, docs auditor) |
| `.agents/MIGRATION.md`            | OpenCode → Antigravity mapping and status         |
| `docs/standards/documentation.md` | How docs and IDs are written and changed          |
