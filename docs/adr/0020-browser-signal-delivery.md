# ADR 0020: Deliver browser tab signals with screen classification

**Status:** ACCEPTED — timing-only decision explicitly approved on 2026-12-01.

## Context

[CR-0002](../change-requests/CR-0002-joint-screen-and-browser-delivery.md) puts the complete browser experience in v1.0. [ADR 0011](./0011-ai-provider-abstraction.md) scheduled active-tab signals for Phase 2.

## Decision

Supersedes only ADR 0011's tab-signal timing: release domain-only signals alongside server-side classification and browser enforcement at the P1 joint gate. Keep ADR 0011's provider abstraction, mock, consent and transient image processing. Retain WXT and both browser builds per ADR 0012.

## Consequences

Browser registration, host-bound readiness and extension release testing become v1 prerequisites. Browser release controls must not expose Android functionality; Android enforcement stays in P2.

## Alternatives considered

Keeping signals in P2 leaves the approved v1 experience incomplete. Shipping signals alone omits browser blocking and registry acceptance. Neither alternative satisfies the approved product scope.

> [CR-0003](../change-requests/CR-0003-adaptive-screen-monitoring.md) preserves the timing and domain-only active-tab event. Its separately consented exception is for one live screen-check prompt, not for that event. The worker dependency is a [separate proposed decision](./0021-local-screen-change-worker.md).

> [CR-0013](../change-requests/CR-0013-android-hand-companion.md) moved Android enforcement into Phase 1 behind `FEATURE_ENFORCEMENT`; the browser timing decision above is unchanged.
