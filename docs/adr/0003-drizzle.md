# ADR 0003: Drizzle ORM for Data Layer

## Context

We require high-performance, type-safe SQL queries with minimal bundle overhead and clear SQL control.

## Decision

Use Drizzle ORM over Prisma or TypeORM.

## Consequences

- Zero-cost abstractions.
- Native TypeScript schema definitions shared across the monorepo.

## Alternatives Considered

- **Prisma:** Considered but has a larger bundle size and less control over SQL queries, and lack of native TypeScript schema definitions.
- **TypeORM:** Considered but lacks type safety and has a larger bundle size.
