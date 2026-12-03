# ADR 0031: Model-free visual change scheduling

**Accepted for implementation and synthetic evaluation (CR-0021); no production signature approval.**

## Context and decision

A locally detected change can schedule a fresh check; only the server classifies relevance. For eligible extension-bound sessions evaluate a lightweight JS worker, no model or remote assets. Capture only after fresh eligibility and abort on host/share/generation loss or Privacy Pause. A candidate must persist for about two seconds; coalesce requests into ScreenCadence. Keep the 5 s dispatch floor, one in flight, fresh confirmation and eligible heartbeat. A detector failure cannot enable unbound dispatch.

Exact horizontal dHash (64 comparisons) and 32×18 block MAE (mean absolute difference in 0–255 luminance units) are a reference on synthetic frames only. Compare the non-image candidate to that reference, including brightness-only changes and similar-layout collisions. The synthetic frozen reference requires **both** Hamming distance ≤1 and block MAE within a predeclared near-zero tolerance. Minimum devices, blind quality budgets and final cutoffs remain undecided. Retaining prior block grids or screen images is prohibited. Keep signatures scoped to one eligible generation; purge on invalidation, never store, transmit or log them. Only readiness and scheduling notifications reach the host.

## Consequences and alternatives

Bound production stays heartbeat-only unless both independent privacy review and quality gates pass. Target comparison-kernel p95 strictly below 1 ms; measure capture/readback, resize, handoff and total separately across Chrome, Edge and Firefox on named minimum devices, with visible/hidden tabs and camera on/off. Freeze tolerances and acceptable misses/extra triggers before blind validation. No positive benchmark is implicit in this decision. Exact grid retention and dispatching on motion alone were rejected. ADR 0021 remains localhost-only for semantic detection and ADR 0029 still governs sensitive-screen vetoes; this adds no sampling permission.
