# SPIKE-0001: Can a self-hosted Transformers.js worker run SigLIP without contacting a third party?

| Field                 | Value                                                                              |
| --------------------- | ---------------------------------------------------------------------------------- |
| Related WP / CR / ADR | M4-03 / CR-0003 / [ADR 0021](../adr/0021-local-screen-change-worker.md) (proposed) |
| Time box              | 15 minutes, feasibility only                                                       |
| Prototype             | `spike/self-hosted-transformers-siglip`, commit `b58efa8` (never merge)            |
| Date                  | 2026-12-01                                                                         |

## 1. Question

Can a dedicated web worker load a real q8 image encoder strictly from the serving origin, produce a finite pooled vector, distinguish two deliberately different synthetic images, and fail locally when either the graph or WASM is absent? Passing is a reason to continue evaluation, **not** acceptance of the M4/M7 feature.

## 2. Method

- Windows build 26200, Intel Core i5-1235U, 15.7 GiB RAM, Node 26.3.1, Playwright 1.65.1. Used the reference project's installed Transformers.js 4.3.2 and its ORT Web 1.31.0-dev.20260914-8d85527a0. No install into the Fokuslah! workspace or changes to dependency manifests.
- Staged the two JSON configs and `onnx/vision_model_quantized.onnx` from [the pinned export](https://huggingface.co/Xenova/siglip-base-patch16-224/tree/4649052661e53c7000355844105f8a1792088239) **before** launching the browser. The graph is 99,499,129 bytes, upstream SHA-256 `ef14a954f3d57e1806666432bd9785004c1dc27100aa260eee0cb0f10a5de058`. The harness verifies six staged digests (both configs, graph, JS bundle, Asyncify loader and WASM). The worker is served from the harness commit. No tokenizer, text encoder or model committed.
- Headless browser, ephemeral loopback port, allowlisted file routes, correct MIME types. Dedicated module worker, WASM single thread, no isolation headers, no proxy worker. Local model root, local models enabled, remote models disabled, local-only model load and explicit same-origin WASM and loader paths. Relevant CSP directives included nonce/strict-dynamic, wasm-unsafe-eval, self-only connections and first-party workers; not a full Next production integration.
- Every successful worker ran two identical 224×224 synthetic patterns followed by a different pattern. Asserted finite pooled output of shape `[1,768]`, near-identical cosine for repeats and lower cosine for the changed pair. No screen capture, provider or extension. Only aggregate values were returned. Synthetic vectors existed in fixture RAM for comparison, **not** a proposed production cache.
- Cold: fresh context. Warm: new worker, same context, model Cache Storage retained. Each failure: fresh context and deliberate local 404. Counted off-origin worker fetch attempts, routed HTTP(S) requests and reported worker CSP violations. Playwright routing disables normal HTTP cache; WASM cache deliberately off. Byte figures are summed local response body lengths, not compressed network measurements.
- Reproduce on the prototype branch: stage the three model files under `build/spike-0001/models/siglip/`, point `SPIKE_NODE_MODULES` at the matching reference dependencies, and run `node tools/spikes/siglip/run.cjs` from the repo root. Select the browser with `SPIKE_BROWSER=chromium` or `firefox`; supply the corresponding Playwright browser. No secrets, camera or test account needed.

## 3. Results

| Browser / context           | Local body bytes served | Import + load | Inference 1 / 2 / 3      | First result (load + inference 1) |
| --------------------------- | ----------------------: | ------------: | ------------------------ | --------------------------------: |
| Chromium 159.0.8154.6, cold |             127,005,158 |      1,899 ms | 919 / 778 / 636 ms       |                          2,818 ms |
| Chromium, warm              |              27,505,204 |      1,608 ms | 1,763 / 1,541 / 1,503 ms |                          3,371 ms |
| Firefox 159, cold           |             127,005,158 |       4340 ms | 1897 / 1805 / 1813 ms    |                           6237 ms |
| Firefox 159, warm           |              27,505,204 |       1815 ms | 1789 / 1774 / 1728 ms    |                           3604 ms |

Times are single-run observations: load is worker-side module import, processor and session creation; first result adds preprocessing and the first inference, excluding worker boot and page navigation. Do not interpret three inferences as p95 or interpret loopback transfer as real download time.

Chromium passed all four scenarios (exit 0). Identical inputs had cosine 1.0000; the changed pair scored 0.6921 in both successful workers. The warm context reused the 99,499,129-byte graph and both configs; it still fetched 26,861,777 bytes of WASM. Lower transfer did not guarantee a faster first output. Cache Storage contained only model/config URL keys. Missing graph: local 404 then model-not-found, no embedding. Missing WASM: three local 404s then backend initialization failed, no embedding. No off-origin attempt or worker CSP violation was observed in these runs. Separately, a deliberately altered JS fixture was rejected by the Node staging hash check before the server started; this was **not** a browser-side cache-corruption test.

Firefox also produced finite pooled outputs in cold and warm workers; repeat and changed cosines: 1.0000 and 0.6921. Missing graph and missing WASM: both returned errors without an embedding. Off-origin attempts observed across the four Firefox cases: 0.

## 4. Conclusion & recommendation

Keep Transformers.js as the reference for ADR 0021. Confidence is high for the tested same-origin path, low for performance and detection quality on users' devices. The graph plus WASM account for over 99% of the cold payload: a smaller JS wrapper alone cannot remove that cost when the graph and backend are held fixed. Do not set a similarity threshold from this pair, gate session start on the model, or cache production embeddings on the basis of this run.

## 5. Follow-ups

- Before production approval, verify redistribution notices for the exact conversion: its pinned Hub metadata identifies the Google base model but did not declare a license in the model-card license field. Package labels (Transformers.js Apache-2.0, ORT Web MIT) do not settle model rights. Review a supported backend pin rather than implicitly approving the reference's development build.
- Agree minimum-device budgets; measure real transfer and static caching under production headers, hidden tabs alongside the camera worker, peak memory, battery, and missed changes versus unnecessary mock-provider calls on representative synthetic sequences. No WebGPU, direct ORT comparison, real-user data or full lifecycle acceptance tests in this spike.
- Integration must still test sensitive-page suppression, eligible heartbeat fallback, quota, fresh confirmation and pause/resume. A failed local inference is never a verdict. Keep ADR 0021 proposed and the allowlist unchanged.
