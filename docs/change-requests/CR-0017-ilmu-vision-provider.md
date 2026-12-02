# CR-0017: Add ILMU Vision as a server-side screen-relevance provider

| Field                         | Value                                            |
| ----------------------------- | ------------------------------------------------ |
| Status                        | APPLIED                                          |
| Requested by                  | Project owner                                    |
| Date                          | 2026-12-02                                       |
| Phase                         | P1 · M4-01 (screen checks only)                  |
| Type                          | NEW_FEATURE                                      |
| Breaking for implemented code | No; additive operator configuration, opt-in only |

## 1. Request (verbatim)

> Add server-side ILMU Vision (`ilmu-vision-v1.3`) provider support (`AI_PROVIDER=ilmu`) for screen monitoring (M4-01)
>
> Requirement:
> Allow Fokuslah!'s NestJS API (`apps/api/src/infrastructure/ai/`) to use ILMU AI Vision (`https://api.ilmu.ai/v1`, default model `ilmu-vision-v1.3`) as an approved server-side screen-relevance provider alongside `mock` and `openai`.
>
> Constraints & invariants (must preserve):
>
> 1. Strictly backend-only: all ILMU requests, API keys, and base URL stay in `apps/api`; zero browser-to-AI requests (`PRV-*` unchanged).
> 2. Approved stack only: ILMU is OpenAI-compatible, so reuse the existing `@ai-sdk/openai` package — no new npm dependencies.
> 3. Environment & transport safety:
>    - Extend `AI_PROVIDER` to allow `ilmu` (alongside `mock` and `openai`).
>    - Configure via `ILMU_API_KEY` (required when `AI_PROVIDER=ilmu`), `ILMU_API_BASE_URL` (optional, defaults to `https://api.ilmu.ai/v1`; must be `https://`), `AI_MODEL_SCREEN` (e.g. `ilmu-vision-v1.3`), and `AI_PROVIDER_RETENTION_VERIFIED=true`.
>    - Keep `redirect: 'error'` and never fall back to ambient SDK base-URL env vars.
> 4. Compatibility & reliability:
>    - Omit OpenAI-only provider options (`store: false`, `strictJsonSchema: true`) that ILMU may reject, while preserving strict `ScreenClassificationSchema` Zod validation, single malformed-output retry (`BR-AI-02`), bounded timeout/cancellation, 600/day owner quota (`BR-AI-01`), verdict-only storage, and metadata-only logging.
> 5. Testing & rollout:
>    - Automated suites remain on `AI_PROVIDER=mock`; production remains fail-closed if no provider is configured.
>    - M4-01 retention verification and the external 30-case evaluation apply to ILMU before production rollout.
>
> Analyze impact across all docs and draft the CR for approval without editing specs or code yet.

## 2. Interpretation

- An operator, not a session host, can select ILMU for screen checks. No automatic failover to OpenAI, mock or another model. Planner, Google, client inference and enforcement release gates are out of scope.
- Share the existing metered dispatch, versioned prompt and strictly validated verdict. The provider changes neither consent and suppression nor the two distinct, fresh IRRELEVANT verdicts at confidence ≥ 0.7 required for a violation. A malformed-output retry is not a second screen check.
- Approval adds a configuration choice; it does **not** authorize sending frames, approve retention, certify accuracy or enable a feature flag.

## 3. Decisions

| Question                                                | Decision                                                                                                                                                                                                                                                                                                                                                                | Decided by                              |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| Which recipient, key and model?                         | Select only from validated API config. ILMU uses its own nonblank key, explicit HTTPS endpoint (default above) and provider-specific default model unless overridden. OpenAI keeps its existing key, fixed endpoint and explicit model. Nothing is configured in clients.                                                                                               | Requester                               |
| What if setup is incomplete?                            | Explicit ILMU selection requires valid settings and affirmative retention verification. Missing production selection leaves AI unavailable; production mock stays forbidden. A redirect, cancellation or upstream failure is not permission to retry against another host.                                                                                              | Requester; existing production contract |
| Which guarantees are vendor-independent?                | Keep local schema validation, BR-AI-01/02, the existing end-to-end timeout, verdict-only persistence and metadata allowlist. Omit the two OpenAI-specific options for ILMU only. Automated tests use no real provider.                                                                                                                                                  | Requester                               |
| How to verify compatibility without weakening ADR 0011? | Keep the existing Chat Completions adapter and `generateObject`. Inspect its serialized request with a stub transport; do not assume omission of SDK options prevents equivalent generated wire fields. If the verified model cannot accept a compatible structured request, keep rollout blocked and seek a separate decision before changing the generation strategy. | Proposal for approval                   |

## 4. Impact analysis

### 4.1 Documentation edits after approval, in apply order

| File and section                                                                             | Current statement or gap → proposed change                                                                                                                                                                                                                                                                    | IDs                                          |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| [Screen monitoring](../features/screen-monitoring.md), provider failure, privacy and testing | Keep all current ACs. Add a server-only provider acceptance case: ILMU defaults, invalid config, transport isolation and parity with OpenAI/mock. Keep recipient disclosure accurate without exposing configuration or introducing client-to-provider calls.                                                  | AC-SCR-16 (proposed); FR-SCR-06/15 unchanged |
| [AI architecture](../architecture/ai.md) §§2–3, 5–6                                          | “Adding another provider = install its `@ai-sdk/*` package” is not true for a compatible endpoint. Distinguish **vendor** from **SDK adapter**; list implemented selectors, provider-specific options, effective model and acceptance gates. Google is an architectural example, not an implemented selector. | ADR 0011 retained                            |
| [Deployment](../architecture/deployment.md) §§4, 6                                           | The current row says “provider API key”; document API-only ILMU settings, opt-in, no fallback, retention evidence, model evaluation and how to disable dispatch.                                                                                                                                              | Existing configuration contract              |
| [Roadmap](../ROADMAP.md), M4-01                                                              | Replace “Mock and one approved real provider configurable” with mock plus independently selectable OpenAI and ILMU for screen checks. Specify adapter checks and provider-specific release evidence.                                                                                                          | M4-01 only                                   |
| [Project state](../PROJECT_STATE.md), M4-01 status and Active Work                           | Keep **In progress**. Separate merged OpenAI/mock work, pending ILMU implementation and outstanding external gates. Do not rewrite historical verification.                                                                                                                                                   | M4-01                                        |
| [Changelog](../CHANGELOG.md), Unreleased                                                     | Record approved scope only on application; record implementation and rollout separately when evidenced.                                                                                                                                                                                                       | CR-0017                                      |

**Reviewed; no normative change:** product scope §5, vision and glossary (same feature, user and consent); business rules §§5/10/13, domain model, permissions, lifecycle and notifications (same inputs, limits, entities and effects); planner and storage (no ILMU document processing); ADR 0011/0020, architecture overview §8 (same SDK and trust boundary); API, database and realtime inventories (no new route, job, event, table or enum); security PRV-01…09 and testing standards (same privacy rules and mock suite). No changes to agent workflows, clients or delivery order. The existing [external evaluation procedure](../../apps/api/tests/ai-eval/README.md) already applies to each real account, endpoint and model.

### 4.2 Implementation and acceptance evidence (future M4-01 work)

| Area                           | Done when                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| API configuration and factory  | Extend `apps/api/src/config/env.ts` and `infrastructure/ai/ai.module.ts`; document placeholders only in the env example. Test ILMU-only defaults, explicit model/base override, missing/blank key, false verification, invalid/non-HTTPS URL, production unset and production mock. Refuse credentials, query or fragment in the override; keep endpoint selection operator-only. Selecting OpenAI never reads ILMU settings as credentials or routing, and vice versa.                                                                                                                                  |
| Wire isolation                 | In `ai-sdk.provider.ts`, use explicit validated key/base and chat model; always reject redirects. Under fake fetch inspect the actual URL, payload and redirect policy with hostile ambient SDK settings. ILMU carries neither `store` nor an OpenAI strict-schema flag, including SDK-injected equivalents; OpenAI keeps its current settings. No live transport in CI.                                                                                                                                                                                                                                 |
| Output, cancellation and quota | Test valid verdict; invalid then valid; twice invalid → `AI_INVALID_OUTPUT`; transport failure, timeout or caller abort → existing unavailable path, no transport retry. One timeout budget across attempts; charge once on success, never on failure. The durable owner/local-date 600 limit and concurrent last-slot protection are shared across providers; a fresh confirmation is separately metered.                                                                                                                                                                                               |
| Audit, privacy and clients     | Replace the hard-coded OpenAI log label with the selected vendor. Use one resolved model identity in adapter and screen-check metadata: omitting the model override must record `ilmu-vision-v1.3`, not `unconfigured`. Provider/model fields already accept strings; no migration or contract regeneration. Test success, malformed, abort and upstream error paths for absence of images, prompts, tab context, keys and raw outputs in logs/traces/storage. Keep generic error codes, telemetry disabled, consent accurate, client network first-party only.                                          |
| Rollout                        | Keep suite configuration on mock; use synthetic adapter fixtures with intercepted transport. Before real dispatch, document dated evidence for the actual account, endpoint and model: transient processing on both success and errors, including any enrichment, and training disabled. Then run the authorized external 30-case screen evaluation against the selected model and prompt before production. Record aggregate outcomes, high-confidence errors and sign-off only; no production frames or case content in Git. A key, flag, or another provider’s evidence does not satisfy either gate. |

No new WP, dependency, public API, DB change or ADR is proposed. M4-03 consumes the same interface; its provider/model metadata is the one integration point to regression-test. An operator can disable real dispatch by unsetting production provider selection; do not silently switch recipients.

### 4.3 External evidence and risks

**Confirmed SDK behavior:** the installed OpenAI chat adapter defaults an omitted `strictJsonSchema` option to true and serializes `response_format.json_schema.strict`. Dropping `providerOptions` alone will not meet the ILMU transport requirement. Test a narrowly scoped ILMU-only normalization of the outgoing schema envelope that omits that key, keeps the schema itself, never logs the body and leaves OpenAI untouched. Do not substitute `strict: false` for omission.

[ILMU’s model catalog](https://www.ilmu.ai/) identifies the requested vision model. Its [API capabilities guide](https://docs.ilmu.ai/docs/models/capabilities) illustrates the proposed base URL and chat format, but the displayed capability matrix covers other models. Neither source establishes the exact vision model’s structured-request compatibility, this account’s retention settings, or Fokuslah! classification quality. Test the actual SDK wire shape before rollout; reverify evidence when the account, endpoint or model changes. If retention cannot be verified, do not dispatch evaluation or production screenshots.

## 5. Application log

Approved by the project owner and applied to the documentation on 2026-12-02.

| Commit    | Applied change                                                       |
| --------- | -------------------------------------------------------------------- |
| `7290cb2` | Record approval.                                                     |
| `a5f723f` | Add AC-SCR-16 to the screen-monitoring specification.                |
| `920cb09` | Define isolated ILMU transport and structured-output behavior.       |
| `6b88452` | Document operator configuration and provider-specific release gates. |
| `9300e0e` | Extend M4-01 acceptance in the roadmap.                              |
| `787701c` | Record pending implementation and validation in project state.       |
| `b5295af` | Record the approved scope in the unreleased changelog.               |

`pnpm docs:check` passed with zero errors and warnings. No implementation, external dispatch, retention verification or model evaluation was performed.
