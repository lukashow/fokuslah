---
name: fokuslah-release-prep
description: Use when a Fokuslah! phase or milestone is about to be released — verifies all acceptance criteria and checks, prepares the changelog section and release checklist, but never tags, pushes, or deploys.
---

# Prepare a release (humans release)

**Slash:** `/fokuslah-release-prep <version>` — the text after the command is the version or milestone being prepared. `/fokuslah-release` is the short entry point that loads this procedure.

Input: target version (`v<phase>.0.0` or a patch) and phase.

## Steps

1. Confirm every WP of the phase is `Done` in `PROJECT_STATE.md` (`ROADMAP.md` phase table). List any that are not and stop if the user did not accept the gap.
2. AC sweep: for every `AC-*` in the phase's feature specs, find the test (grep the AC id) and run the suites. Produce an AC → test → result table; manual ACs need a recorded checklist run.
3. Full verification: `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, `pnpm test`, `pnpm test:e2e:api`, `pnpm test:e2e:web`, `pnpm test:e2e:extension` (P1 joint gate onward; also verify Firefox and both browser packages), `pnpm generate` drift check, `pnpm i18n:check`, `pnpm docs:check`, `pnpm build`, Android build/tests (`:app:assembleDebug :app:testDebugUnitTest :app:lint`, signed release AAB; P1 onward), `pnpm audit --prod`.
4. Security & privacy: walk `docs/standards/security.md` §10 checklist and PRV-01…09; run the no-external-requests Playwright test.
5. Operational readiness: `deploy/` files match `architecture/deployment.md`; `.env.example` / `deploy/.env.production.example` list every variable; migrations are backward compatible; feature flags for this phase documented for enabling.
6. Prepare (on a branch `chore/release-v<x.y.z>`): rewrite `CHANGELOG.md` `[Unreleased]` into a proposed `## [x.y.z] - YYYY-MM-DD` section **as a draft for the human** (leave `[Unreleased]` heading in place above it); bump versions only if the user asked. Commit `chore(repo): prepare release notes for v<x.y.z>`.
7. Report: readiness verdict, AC table, check results, open risks, and the exact human steps: review PR, merge, tag `v<x.y.z>`, release workflow, deploy per `deploy/README.md`, enable feature flags.

Never run `git tag`, `git push`, deployment commands, or change production configuration.
