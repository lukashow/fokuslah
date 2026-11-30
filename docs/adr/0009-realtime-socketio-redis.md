# ADR 0009: Socket.IO Realtime Gateway, Redis, and BullMQ

## Context

Cross-device session sync, phone camera companion signals, device pairing, enforcement state pushes, and Phase 4 study rooms require bidirectional realtime messaging. Email, push, AI jobs, and maintenance tasks require background processing. Redis already exists in the scaffold's docker-compose.

## Decision

- Realtime: `@nestjs/websockets` with `@nestjs/platform-socket.io` (Socket.IO 4) and `@socket.io/redis-adapter`.
- Redis 7 is part of the stack for: Socket.IO adapter, throttler storage, presence, short-lived caches, and BullMQ queues.
- Background jobs: BullMQ via `@nestjs/bullmq`, workers running inside the API process (can be disabled per instance).

## Consequences

- Realtime events are change notifications; REST remains the source of truth for state.
- One more infrastructure service (Redis) to operate and back up (AOF).
- Android uses the Socket.IO Java client.

## Alternatives Considered

- **Raw WebSockets (ws):** No rooms, reconnection, or acknowledgments out of the box.
- **Server-Sent Events + polling:** Not bidirectional; pairing and lockdown would lag.
- **@nestjs/schedule without Redis:** Not durable or distributable; no retries.
