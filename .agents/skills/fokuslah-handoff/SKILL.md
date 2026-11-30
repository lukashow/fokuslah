---
name: fokuslah-handoff
description: Use before ending a Fokuslah! session with unfinished work, when context is nearly full, or when the user asks to pause — records exact resume instructions in PROJECT_STATE Active Work so a fresh agent can continue.
---

# Hand off unfinished work

**Slash:** `/fokuslah-handoff [notes]` — Optional text after the command is extra context for the handoff record.

## Steps

1. Finish or revert the step in progress so the tree compiles; commit completed units with `fokuslah-commit`. List anything intentionally left uncommitted.
2. Run the scoped checks for what you changed; note results.
3. Update the **Active Work** table in `docs/PROJECT_STATE.md` (one row per active WP/CR):

| Column               | Content                                     |
| -------------------- | ------------------------------------------- |
| Item                 | WP / CR / bug id                            |
| Branch               | current branch                              |
| Last commit          | short hash + subject                        |
| Done so far          | commit-plan steps completed (numbers)       |
| Next step            | the exact next commit-plan step and file(s) |
| Blockers / questions | open questions for the user, failing checks |
| Updated              | YYYY-MM-DD                                  |

4. If the commit plan is not in the repo, paste the remaining plan steps into "Next step" (keep it short) or the Status Log.
5. Commit: `docs(docs): record handoff for <item>` with `Refs: <item>`.
6. Reply with the row you wrote and the command the next session should start with: `/fk-resume`.

Never mark a WP `Done` during handoff.
