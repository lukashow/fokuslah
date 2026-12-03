# ADR 0029: Local sensitive-screen veto for optional browser-only SCREEN

**Status: ACCEPTED for specification by CR-0019.** Production assets, calibrated threshold and rollout are not approved.

## Context

[ADR 0020](./0020-browser-signal-delivery.md) still governs bound tab signals. This decision supersedes only the change-only worker role and universal heartbeat fallback in [ADR 0021](./0021-local-screen-change-worker.md). A native share identifies neither private tabs nor their URLs.

## Decision

Keep the server as the sole relevance classifier. Package fixed sensitive-screen text projections from the matching SigLIP checkpoint as first-party assets. Before release verify checkpoint, projection, shape and normalization against reference image/text pairs; a pooled change vector is not automatically a compatible image projection. Do not load a text tower in the browser. Reject missing or mismatched assets. No new dependency is approved.

Apply the veto inside the worker before any upload. Never export embeddings, scores or inferred sensitive categories. A bound host first applies deterministic exclusions; an unbound host needs separate informed consent and must not dispatch if the veto cannot run. Privacy Pause invalidates outstanding visual evidence without ending the native share.

## Consequences

A non-match can expose a sensitive frame to the configured provider. Measure misses, benign drops and latency on supported devices using authorized synthetic fixtures. Retain the existing rights and privacy release gates. Do not treat a passed veto as a relevance verdict or as permission for enrichment.

## Alternatives considered

Extension-only preserves deterministic exclusion but does not serve unbound users. Unfiltered fallback heartbeat ignores the consented protection. Sending a frame off-device to determine whether it is sensitive defeats a pre-upload veto.
