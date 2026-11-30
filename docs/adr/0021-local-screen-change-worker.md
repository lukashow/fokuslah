# ADR 0021: Local screen-change detection runtime

**Status: PROPOSED — separate approval required.** [CR-0003](../change-requests/CR-0003-adaptive-screen-monitoring.md) approves product behavior, not a library, model artifact or version.

## Context

Only the configured server provider classifies. Local SigLIP is a change detector; it neither decides relevance nor supplies confirming evidence. The product now departs from the periodic-only reading of [ADR 0011](./0011-ai-provider-abstraction.md). The ordinary domain-only signal and joint timing from [ADR 0020](./0020-browser-signal-delivery.md) stand; separately consented live prompt enrichment is not part of that event. WXT remains the browser stack.

## Proposed decision

Evaluate a pinned browser SigLIP vision encoder in a dedicated web worker, separate from the camera worker. Prefer a packaged model/processor wrapper _if_ its total cost and reproducibility meet the budget; compare a minimal ONNX Runtime Web wrapper with explicit preprocessing. Self-host model, config, processor, graph/shards, worker/loader and WASM at the app origin. Enable local assets, disable remote model loading and require a checksum/version manifest. No approved dependency entry or version change until a decision names the exact package, model revision and redistribution license.

## Alternatives and consequences

A packaged Transformers.js wrapper reduces preprocessing glue but adds runtime and asset surface. A minimal ONNX wrapper offers tighter control but needs equivalence tests for preprocessing/output. Hash-only detection is the comparison baseline; heartbeat-only is the runtime fallback, not a second classifier. Embeddings are transient inference intermediates unless a separate privacy review authorizes caching. No camera input or remote provider calls from this worker.

Before acceptance record artifact licenses and direct/transitive runtime inventory, cold/warm download and startup size/time, memory, CPU/battery and hidden-tab behavior alongside the M3 camera worker on supported Chrome/Firefox hardware. Measure missed changes against saved calls on synthetic/authorized inputs; set similarity, debounce and performance budgets from evidence. Test missing assets, WASM fallback, no remote traffic and no user-derived caches. Bring the measured choice to the user before adding dependencies, model assets or allowlist entries.
