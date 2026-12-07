# Spikes

A spike is a **time-boxed technical investigation** that answers one question before committing to an implementation (e.g. "Can MediaPipe keep ≥ 1 fps in a hidden Firefox tab?").

Rules:

1. One file per spike: `SPIKE-<NNNN>-<kebab-slug>.md` from [`_template.md`](./_template.md). If the roadmap names a home for the results (e.g. `architecture/monitoring.md` §8), record results there and link the spike file.
2. Spike code lives on a branch `spike/<slug>` and is **never merged**. Only the findings document is committed to the main branch.
3. A spike ends with a recommendation. If it changes a decision, write an ADR; if it changes requirements, open a CR.
4. Respect the time box; when it runs out, record what is known and stop.

## Index

| Spike                                               | Question                                                         | Outcome                                                                                         | Date       |
| --------------------------------------------------- | ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ---------- |
| [SPIKE-0001](./SPIKE-0001-self-hosted-siglip.md)    | Self-hosted Transformers.js SigLIP worker?                       | Cold, warm and missing-asset cases passed on Chromium and Firefox. Runtime approval pending.    | 2026-12-01 |
| [SPIKE-0002](./SPIKE-0002-hand-activity-demo.md)    | Can webcam hand landmarks tell working / idle / holding a phone? | Yes with per-user calibration (medium confidence); led to CR-0012                               | 2026-12-01 |
| [SPIKE-0003](./SPIKE-0003-hidden-tab-monitoring.md) | Can a classic worker keep face detection alive in hidden tabs?   | Worker tick holds 10 fps in Chromium and Firefox; Edge and native hidden state still to confirm | 2026-12-02 |
| [SPIKE-0004](./SPIKE-0004-hosted-first-password.md) | Does hosted Firebase support first-password-only attachment? | Candidate failed; hosted setup remains off pending a supported operation or separately approved authority. | 2026-12-07 |
