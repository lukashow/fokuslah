---
name: fokuslah-release
description: Use to prepare a Fokuslah! release or milestone (changelog section, checklist, verification) without tagging, pushing, or deploying — humans cut the release.
---

# Prepare a release (entry point)

**Slash:** `/fokuslah-release <version>` — the text after the command is the version or milestone being prepared (e.g. `v1.0.0`).

Thin entry point over `fokuslah-release-prep`.

## Steps

1. Read the `fokuslah-release-prep` skill and follow it for the named version or milestone.
2. Verify the acceptance criteria and checks of every WP in scope; report anything unverified rather than assuming it passes.
3. Prepare the `CHANGELOG.md` section and the release checklist as a proposal.

## Never

- No tags, no pushes, no deploys, no version bumps in package manifests unless the human asks for them in a follow-up.
- Do not mark a WP `Done` in `docs/PROJECT_STATE.md` if any of its checks did not actually run and pass.
