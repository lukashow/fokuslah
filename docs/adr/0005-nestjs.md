# ADR 0005: NestJS for Backend API

## Context

We require an enterprise-grade, modular, and maintainable Node.js framework.

## Decision

Select NestJS with Fastify/Express platform.

## Consequences

- Modular architecture with dependency injection.
- Built-in support for OpenAPI and GraphQL.

## Alternatives Considered

- **Express.js:** Considered but lacks built-in modularity and dependency injection.
- **Koa.js:** Considered but lacks the enterprise-grade features and community support of NestJS.
- **Hapi.js:** Considered but has a steeper learning curve and less community support compared to NestJS.
- **AdonisJS:** Considered but less popular and has a smaller ecosystem compared to NestJS.
