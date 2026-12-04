# ADR 0031: Model-free visual change scheduling

**Accepted for production (CR-0021, 2026-12-04); applies to direct browser-only SCREEN under CR-0024.**

## Context and decision

A locally detected change can schedule a fresh check; only the server classifies relevance. For eligible direct browser-only SCREEN sessions run a lightweight JS worker (`model-free.worker.ts`), no model or remote assets. Capture only after fresh eligibility and abort on host/share/generation loss or Privacy Pause. A candidate must persist for about two seconds; coalesce requests into ScreenCadence. Keep the 5 s dispatch floor, one in flight, fresh confirmation and eligible heartbeat. A detector failure degrades to eligible heartbeat-only and cannot grant capture or upload eligibility. The host must still hold the direct screen lease and have current consent, quota and a live share; the worker does not read extension, URL or tab signals.

Exact horizontal dHash (64 comparisons) and 32×18 block MAE (mean absolute difference in 0–255 luminance units) are a reference on synthetic frames only. Retaining prior block grids or screen images is prohibited. The accepted production signature (`ModelFreeChange`) retains only **36 bits (4.5 bytes)** per anchor in worker RAM: a 32-bit unsigned contrast bitmask computed over an ephemeral per-generation random cell-pair basis (`crypto.getRandomValues(new Uint16Array(256))`) plus a 4-bit coarse mean brightness (`0..15`). It triggers when Hamming distance ≥ 4 or brightness delta ≥ 2, settles at Hamming ≤ 1 and brightness delta ≤ 1 for ≥ 2000 ms, auto-purges after 60 s TTL or any invalidation, zeroes transient pixel buffers (`pixels.fill(0)`, `bitmap.close()`, `canvas.width = canvas.height = 0`), and never stores, transmits, or logs signatures. Only readiness and scheduling notifications reach the host.

## Evaluation evidence (2026-12-04)

- **Pre-registered blind quality budget:** ≤ 5% missed transitions, ≤ 10% extra triggers vs exact 64-bit dHash + 32×18 MAE reference across 200 synthetic sequences (dark→dark, light→light, dark↔light, shared-chrome different-content, uniform brightness shift, frozen, cursor/clock noise, brief Alt-Tab, continuous motion).
  - Earlier 16-bit candidate missed 15/120 (12.5%, failing on shared-chrome layouts).
  - Accepted **32-bit** candidate achieved **0/120 (0.0%) missed transitions** and **0/80 (0.0%) extra triggers** (kernel p50 `0.0056 ms`, p95 `0.0283 ms` in Node/V8).
- **3-browser worker latency (40 samples/browser, Intel Core i5-1235U / 15.7 GB RAM, Windows 11 x64):**
  - **Chrome 158.0.8127.89:** capture+JPEG p50 `12.7 ms` / p95 `15.5 ms`; resize+readback p50 `2.9 ms` / p95 `4.4 ms`; kernel p50 `0.0 ms` / p95 `0.3 ms`; total p50 `16.2 ms` / p95 `19.0 ms`.
  - **Edge 158.0.4370.45:** capture+JPEG p50 `13.7 ms` / p95 `18.0 ms`; resize+readback p50 `3.0 ms` / p95 `5.2 ms`; kernel p50 `0.0 ms` / p95 `0.2 ms`; total p50 `17.1 ms` / p95 `23.1 ms`.
  - **Firefox 159.0:** capture+JPEG p50 `12.0 ms` / p95 `18.0 ms`; resize+readback p50 `7.0 ms` / p95 `13.0 ms`; kernel p50 `0.0 ms` / p95 `≤ 1.0 ms` (1 ms timer quantization); total p50 `22.0 ms` / p95 `38.0 ms`.

## Consequences and alternatives

Direct browser-only production uses the 32-bit zero-model worker via `reviewedBoundDetector()` (the historical name is not an extension requirement) and falls back cleanly to eligible heartbeat-only if the worker fails or `OffscreenCanvas` is unavailable. Exact grid retention and dispatching on motion alone remain rejected. ADR 0021 remains localhost-only for semantic detection and ADR 0029 still governs sensitive-screen vetoes; this adds no sampling permission.
