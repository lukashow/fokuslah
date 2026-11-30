# ADR 0020: Deliver browser tab signals with screen classification

**Status:** PROPOSED — separate architectural approval required before implementation depends on this change.

## Context
[CR-0002](../change-requests/CR-0002-joint-screen-and-browser-delivery.md) puts the complete browser experience in v1.0. [ADR 0011](./0011-ai-provider-abstraction.md) scheduled active-tab signals for Phase 2.

## Decision
On approval, supersede only ADR 0011's tab-signal timing: release domain-only signals alongside server-side classification and browser enforcement at the P1 joint gate. Keep ADR 0011's provider abstraction, mock, consent and transient image processing. Retain WXT and both browser builds per ADR 0012.

## Consequences
Browser registration, host-bound readiness and extension release testing become v1 prerequisites. Browser release controls must not expose Android functionality; Android enforcement stays in P2.

## Alternatives considered
Keeping signals in P2 leaves the approved v1 experience incomplete. Shipping signals alone omits browser blocking and registry acceptance. Neither alternative satisfies the approved product scope.
