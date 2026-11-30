---
name: fokuslah-implement-wp
description: Use to implement a Fokuslah! roadmap work package (e.g. M2-03) or a specified feature end to end — brief, commit plan, small verified commits, self-review, state update, and report.
---

# Implement a work package

**Slash:** `/fokuslah-implement-wp <WP-id>` — the text after the command is the work package or feature to implement. With no id, use the first eligible WP in roadmap delivery order that is not Done in docs/PROJECT_STATE.md. `/fokuslah-implement` is the same procedure with that default resolution built in.

Follow AGENTS.md §7 (workflow), §9 (small commits), §11 (Definition of Done). This skill makes those steps concrete.

## 0. Preconditions

1. Load `fokuslah-orient` steps 1–5 if you have not in this session.
2. `git status --short`: if there are uncommitted changes you did not make, stop and ask.
3. Branch: if on `main`/`master`, create `git switch -c feat/<wp-id-lowercase>-<short-slug>` (e.g. `feat/m2-03-focus-sessions-api`). Never push.
4. Confirm every earlier WP this one depends on is `Done` in `PROJECT_STATE.md`; if not, ask.

## 1. Implementation brief (write it in your reply)

Fill [`templates/brief.md`](templates/brief.md): ACs in scope, rules, endpoints, tables, events, UI routes, explicitly out of scope, open questions. If any open question affects behavior, ask now (AGENTS.md §8.3) and continue only with unaffected parts.

## 2. Commit plan

Produce an ordered list of commits (format in `templates/brief.md` §Commit plan), bottom-up: shared → schemas → db → api → generated → web/extension/android → docs/state. Each line = one commit subject. Share it, then proceed (do not wait unless the user asked for plan-only).

Use the specialised skills for parts of the plan:

- API endpoints/contracts → `fokuslah-api-change`
- Tables/migrations → `fokuslah-db-migration`
- Web screens → `fokuslah-web-feature`
- Extension → `fokuslah-extension-feature`; Android → `fokuslah-android-feature`

## 3. Execute

For each plan step: implement → run scoped checks → commit with `fokuslah-commit`. After every ~5 commits, or before any long-running step, update the Active Work row in `PROJECT_STATE.md` (see `fokuslah-handoff`) — that commit can wait until the end if the session is healthy.

If you discover the spec is wrong or incomplete: stop that step, ask the user, and record the answer through `fokuslah-requirement-change` (small CR). Never silently diverge.

## 4. Verify (full)

Run every applicable command and record the results (AGENTS.md §4):
`pnpm lint`, `pnpm typecheck`, `pnpm format:check`, `pnpm test`, `pnpm test:e2e:api` (if API touched), `pnpm test:e2e:web` (if web touched), `pnpm generate` + drift check (if API/schemas touched), `pnpm i18n:check` (if UI strings touched), `pnpm docs:check` (if docs touched), Android Gradle tasks (if Kotlin/SDK touched).
Map every in-scope AC to a passing test name. Missing AC coverage = not done.

## 5. Self-review

Launch the `fokuslah-reviewer` subagent with: the WP id, the base commit (`git merge-base HEAD main` or the first commit of the branch), and the spec paths. Fix every `BLOCKER`/`MAJOR` finding with new small commits; re-run affected checks.

## 6. Close

1. `PROJECT_STATE.md`: WP status (`Done` only if §4 all passed, else `In progress` with notes); remove/update the Active Work row; add any discovered known issues.
2. `CHANGELOG.md` `[Unreleased]` for user-visible or developer-relevant changes.
3. Commit these docs separately (`docs(docs): mark <wp> done in project state`).
4. Report using AGENTS.md §11 template, including the AC → test mapping.
