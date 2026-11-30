# ADR 0014: Local Encrypted File Storage

## Context

Phase 3 accepts reference documents for AI task generation; data exports also produce files. The team prefers not to operate an object storage service.

## Decision

Store files on the API host filesystem under `fokuslah-data/` (a Docker volume in production). Every object is named by UUID only and encrypted with AES-256-GCM using versioned keys from the environment, through a single `StorageService`.

## Consequences

- No extra service; backups include the encrypted directory plus the database.
- Horizontal scaling of the API would require a shared volume or migrating to S3-compatible storage behind the same `StorageService` interface.
- Encryption keys must be backed up separately from data.

## Alternatives Considered

- **S3-compatible storage (MinIO/S3):** More scalable; more operational overhead for the current scope.
- **Postgres bytea / text only:** Bloats the database and backups.
