---
name: fokuslah-review
description: Use to review Fokuslah! changes (a branch, commit range, or work package) against the specs, AGENTS.md rules, security/privacy rules, tests, and commit hygiene — produces severity-ordered findings and a verdict without editing code.
---

# Review changes

**Slash:** `/fokuslah-review [range | WP/CR/bug id]` — Optional text after the command selects the range or work item (default: the current branch against its merge base). Delegate to the `fokuslah-reviewer` agent when the runtime supports subagents; otherwise follow this skill yourself in read-only mode.

Inputs: a commit range (default: `$(git merge-base HEAD main)..HEAD`, use `master` if `main` does not exist), the WP/CR/bug id, and the spec paths.

## 1. Gather

- `git log --oneline <range>`, `git diff --stat <range>`, then read the full diff per file (`git diff <range> -- <path>`).
- Read the spec sections and rule IDs the work claims to implement.

## 2. Check (each item → finding if violated)

| Area               | Checks                                                                                                                                                                                         |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Spec conformance   | Every in-scope AC has a test that asserts it; behavior matches BR/FR exactly (numbers, error codes, status codes); nothing outside scope or from a later phase                                 |
| Contracts          | Schemas only in `@fokuslah/schemas`; DTOs via `createZodDto`; no hand-written API types/clients; generated files regenerated, not hand-edited (drift check)                                    |
| Authorization      | Repository queries scoped by `userId`; cross-user access test returns 404; guards/decorators per `architecture/auth.md`                                                                        |
| Privacy & security | PRV-01…09; no secrets/PII/images/tokens in logs or responses; input validated; rate limits where specified                                                                                     |
| Data               | Migrations generated and reviewed; constraints/indexes; no edits to merged migrations; transactions/locks where rules require                                                                  |
| Code rules         | No `any`, `!`, `@ts-ignore`, TS `enum`; `Clock` instead of `Date.now()` in services; constants from `limits.ts`; no `console.log`; no forbidden imports (ADR 0019); approved dependencies only |
| Frontend           | Strings translated in 3 locales; loading/empty/error states; accessibility (labels, keyboard); icons via `<Icon>`; server state in TanStack Query                                              |
| Tests              | Deterministic (fake clock, mocks per testing standard); no skipped/weakened tests; coverage thresholds                                                                                         |
| Commits            | Small, single-unit, conventional messages with `Refs:` trailer; generated artifacts in separate commits; no unrelated files                                                                    |
| Docs               | PROJECT_STATE/CHANGELOG updated; spec changes went through a CR; `pnpm docs:check` passes                                                                                                      |

Run checks yourself when permitted: `pnpm lint`, `pnpm typecheck`, relevant tests, `pnpm generate` + `git diff --exit-code`, `pnpm docs:check`. Report which you ran.

## 3. Output

```markdown
**Verdict:** APPROVE | CHANGES_REQUESTED
**Scope reviewed:** <range>, <N commits>, <files>
**Checks run:** <command → result>

### Findings

1. [BLOCKER|MAJOR|MINOR|NIT] path:line — problem — rule/spec reference — suggested fix

### AC coverage

| AC | Test | Status |
```

BLOCKER/MAJOR ⇒ CHANGES_REQUESTED. Do not edit files during review.
