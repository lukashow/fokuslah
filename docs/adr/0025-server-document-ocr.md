# ADR 0025: Self-hosted OCR and rendering for planner documents

**Status: PROPOSED — runtime, language data and resource envelope pending.** [CR-0011](../change-requests/CR-0011-calendar-import-ocr-milestones.md) authorizes the server-only extraction boundary. [ADR 0011](./0011-ai-provider-abstraction.md) and [ADR 0014](./0014-local-encrypted-file-storage.md) remain in force.

## Context

Existing text extraction remains preferable for selectable PDF text. Scanned pages and PNG/JPEG photographs of printed briefs need recognition before the text-only planning model can analyze them. Files and rasterized pages must never be sent to an OCR service or planning provider.

## Decision (proposed)

Compare a packaged native OCR engine (for example [Tesseract](https://tesseract-ocr.github.io/tessdoc/)) and a server-local worker implementation, paired with an offline PDF rasterizer (for example [PDF.js](https://mozilla.github.io/pdf.js/)). Evaluate isolation, bounded memory-only raster processing and cancellation on the deployment host; a wrapper is not by itself evidence of isolation. Bundle any approved models, fonts, languages and runtime binaries at build time. Do not assume UI locale support implies OCR language support.

## Consequences

Before M9-02 uses a runtime, benchmark licensed or synthetic printed page, mixed PDF and photo fixtures. Measure recognition quality for proposed languages (especially dates), decoded pixels, pages, concurrency, peak memory, CPU, cold start and timeout behavior. Record supported/unsupported inputs, failure cleanup, reproducible packaging and redistribution terms for every asset; approve the operational limits and chosen runtime separately. No library, service, language pack or outbound origin is approved by this proposal.

## Alternatives considered

- Native extraction only is still the fast path, not a solution for a scanned page. Preserve good text rather than OCRing a whole mixed PDF twice.
- Client OCR or a cloud vision/OCR fallback would cross the approved boundary. Return an actionable failure (replace the file, paste text, or explicitly omit it); do not forward source media.
