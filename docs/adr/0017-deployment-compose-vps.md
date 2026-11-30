# ADR 0017: Docker Compose Deployment on a Single VPS

## Context

The team needs a simple, low-cost production environment for the web app, API, PostgreSQL, Redis, file storage, and later LiveKit.

## Decision

Deploy with Docker Compose on one Linux VPS behind Caddy (automatic TLS). Images are built in CI and pushed to GHCR; migrations run via a one-shot container; nightly backups of the database and storage volume. Observability is limited to structured logs (Pino), health endpoints, and audit logs.

## Consequences

- Simple operations; vertical scaling only. Moving to a managed platform later is possible because everything is containerized and configured by environment variables.

## Alternatives Considered

- **Fly.io:** Managed containers; less control over volumes and UDP for LiveKit.
- **AWS ECS + RDS / Kubernetes:** Production-grade but heavy operational overhead for the team size.
