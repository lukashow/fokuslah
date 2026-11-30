# ADR 0001: Monorepo Architecture with Turborepo & pnpm

## Context

We need to manage multiple apps (Web, API, Extension, Android) and shared libraries (Schemas, DB, UI, Config).

## Decision

Adopt Turborepo with pnpm workspaces.

## Consequences

- Fast cached builds.
- Shared single-source schemas across frontend, backend, and extension.

## Alternatives Considered

- **Separate Repositories:** Each app and library in its own repo. This would lead to duplication of shared code and more complex dependency management.
- **Lerna:** Considered but Turborepo offers better caching and performance for our use case.
- **Yarn Workspaces:** Considered but pnpm is more efficient in terms of disk space and speed, especially for large monorepos.
