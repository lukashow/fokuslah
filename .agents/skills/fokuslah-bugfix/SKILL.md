---
name: fokuslah-bugfix
description: Use to fix a reported Fokuslah! defect or failing test — reproduce with a test first, decide whether it is a code bug or a spec gap, fix with a regression test in small commits, and report.
---

# Fix a bug

**Slash:** `/fokuslah-fix <description or failing output>` — The text after the command describes the defect or pastes the failing output.

## 1. Triage

1. Restate the bug: observed vs expected behavior, platform, steps (from the user, issue, or failing test output).
2. Find the governing spec: which `BR-*`, `FR-*`, or `AC-*` defines the expected behavior?
   - Spec defines it and code disagrees → **code bug** (continue).
   - Spec is silent or contradicts the user's expectation → **spec gap**: stop and use `fokuslah-requirement-change`; do not "fix" behavior the spec defines.
3. Branch: `git switch -c fix/<short-slug>` if on `main`/`master`.

## 2. Reproduce

1. Write the smallest automated test that fails for the reported reason (unit test where possible; API e2e or Playwright only if needed). Name it after the bug: `it('regression: <short description> (<issue/AC id>)', …)`.
2. Run it and confirm it fails **for the expected reason**; keep the failure output for the report.
3. If it cannot be reproduced, report what you tried and ask for more information. Do not guess-fix.

## 3. Fix

1. Find the root cause (not the symptom). Check for the same defect pattern elsewhere (grep) and list other occurrences.
2. Implement the minimal fix. Commit the fix **together with** the regression test (`fix(<scope>): <subject>`, `Refs: #<issue> | <AC id>`), using `fokuslah-commit`. Additional occurrences: separate commits each with their own test.
3. If the fix requires a breaking API/DB change, stop and ask (AGENTS.md §8.2).

## 4. Verify & close

1. Run the affected package suites plus `pnpm lint`/`pnpm typecheck`.
2. Add a `Fixed` line to `CHANGELOG.md` `[Unreleased]` for user-visible bugs; remove the item from `PROJECT_STATE.md` Known Issues if listed.
3. Report (AGENTS.md §11) including: root cause, failing-before/passing-after evidence, other occurrences.
