# ADR 0002: OpenAPI Contract-First SDK Generation

## Context

We support Web, Extension, and Kotlin Android clients needing API contracts.

## Decision

NestJS generates OpenAPI specification, generating TypeScript and Kotlin SDKs into `packages/sdk/`.

## Alternatives Considered

- **tRPC:** Considered but OpenAPI is more widely supported and allows for better SDK generation across multiple languages, especially for Kotlin Android clients.
