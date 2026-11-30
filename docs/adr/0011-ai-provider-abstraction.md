# ADR 0011: Provider-Agnostic AI via Vercel AI SDK; Hybrid Screen Monitoring

## Context

Screen content monitoring (Phase 1) and the AI study coach (Phase 3) need LLM capabilities (vision classification and structured generation). The provider should be replaceable without code changes.

## Decision

- Use the Vercel AI SDK (`ai`) with provider adapters (`@ai-sdk/google`, `@ai-sdk/openai`) selected by `AI_PROVIDER`; all calls use `generateObject` with Zod schemas, behind an internal `AiProvider` interface with a deterministic mock for tests.
- Screen monitoring is **hybrid**: Phase 1 sends periodic downscaled screen frames to the API, which classifies them with a multimodal model and stores only the classification; Phase 2 adds active-tab domain signals from the extension for cheap deterministic detection.
- Planning allocation is deterministic; the LLM only produces task breakdowns and narrative/suggestions.

## Consequences

- Per-user daily AI quotas are required to control cost.
- Screen frames are processed transiently by a third-party provider; this is disclosed in the consent dialog and the provider account must have training on API data disabled.

## Alternatives Considered

- **Single provider SDK:** Simpler but locks the project to one vendor.
- **Local OCR + keyword matching:** Better privacy but low accuracy for relevance judgments.

> Superseded by [ADR 0020](./0020-browser-signal-delivery.md) **only for the timing of browser tab signals**. The provider abstraction and transient server classification remain in force. For the current capture cadence see [BR-SCR-01](../business/feature-rules.md) as changed by CR-0003; [ADR 0021](./0021-local-screen-change-worker.md) is a proposal for the worker dependency, not an accepted replacement provider.
