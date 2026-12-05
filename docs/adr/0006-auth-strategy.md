# ADR 0006: Stateless JWT with Refresh Token Rotation

## Context

Multi-client architecture requires secure and scalable authentication.

## Decision

Short-lived JWT access tokens with long-lived hashed refresh tokens in PostgreSQL.

## Consequences

- Stateless authentication with minimal server-side storage.
- Refresh token rotation enhances security by invalidating old tokens.

## Alternatives Considered

- **Session-based Authentication:** Considered but requires server-side session storage, which is less scalable and more complex to manage across multiple clients.
- **OAuth 2.0:** Considered but adds unnecessary complexity for our use case, as we control both the client and server.
- **JWT without Refresh Tokens:** Considered but lacks the ability to revoke access tokens, leading to potential security risks

> Superseded by [ADR 0032](./0032-firebase-web-auth-broker.md), which preserves the JWT and refresh-session architecture.
