---
description: Review the current branch (or a given commit range / WP) with the read-only fokuslah-reviewer subagent
agent: fokuslah-reviewer
subagent: true
---

Review: $ARGUMENTS

If no range was given, review the current branch against its merge base with main (or master).

Commits on this branch:

!`git log --oneline "$(git merge-base HEAD main 2>/dev/null || git merge-base HEAD master 2>/dev/null || git rev-list --max-parents=0 HEAD | tail -n 1)"..HEAD 2>/dev/null | head -n 60`
