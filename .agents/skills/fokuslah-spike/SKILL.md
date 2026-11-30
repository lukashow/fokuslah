---
name: fokuslah-spike
description: Use for a time-boxed Fokuslah! technical investigation (feasibility, performance, browser/device behavior, library evaluation) — prototype on a throwaway branch and record findings and a recommendation in docs.
---

# Run a spike

**Slash:** `/fokuslah-spike <question and time box>` — The text after the command is the question to investigate and its time box.

Authority: `docs/spikes/README.md`.

## Steps

1. Define the question with a measurable success criterion and agree the time box with the user (default: what fits in this session).
2. Note the current branch, then `git switch -c spike/<slug>`. Prototype code here only; it is **never merged**. Commit freely on this branch (still conventional messages).
3. Measure. Record environment details (OS, browser/device + versions), method, and raw numbers.
4. Switch back to the original branch (`git switch -`). Write results:
   - If the roadmap names a destination (e.g. `docs/architecture/monitoring.md` §8 for M3-01), fill it there and also create the spike file.
   - Create `docs/spikes/SPIKE-NNNN-<slug>.md` from `_template.md`; add the index row.
5. Recommendation → follow-up: proceed as specified / ADR (`fokuslah-adr`) / CR (`fokuslah-requirement-change`) / WP change. Ask the user before acting on any follow-up that changes decisions or requirements.
6. `pnpm docs:check`; commit the findings on the original branch: `docs(docs): record spike-NNNN <topic> results`.
7. Report: answer, confidence, evidence, recommendation, the spike branch name (left for reference; the user decides whether to delete it).
