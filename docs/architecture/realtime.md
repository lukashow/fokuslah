# Realtime Architecture (Socket.IO)

> **Authority:** Realtime transport, rooms, authentication, event catalog conventions. Decision: [ADR 0009](../adr/0009-realtime-socketio-redis.md).

## 1. Transport

| Item       | Value                                                                                                                                          |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Server     | `@nestjs/websockets` + `@nestjs/platform-socket.io` (Socket.IO 4), single gateway `RealtimeGateway` in `apps/api/src/infrastructure/realtime/` |
| Path       | `/socket.io` (same origin as API)                                                                                                              |
| Namespace  | default `/` only                                                                                                                               |
| Scaling    | `@socket.io/redis-adapter` (Redis pub/sub) so multiple API instances share rooms                                                               |
| Clients    | Web & extension: `socket.io-client`; Android: `io.socket:socket.io-client` (Java)                                                              |
| Transports | WebSocket first, polling fallback allowed (web only)                                                                                           |

## 2. Authentication

- Handshake: `io(url, { auth: { token: accessToken, clientType } })`. The gateway verifies the JWT (same secret/claims as HTTP), applies account-status gates, and rejects with `connect_error` `{ code: 'UNAUTHENTICATED' }` on failure.
- On access-token expiry the server does **not** disconnect; clients reconnect with a fresh token after refresh. The server disconnects all sockets of an auth session immediately when it is revoked (logout, logout-all, device removal, password reset).
- Camera companion sockets use the companion token, issued to the user's Android app when it accepts a Companion Offer (BR-PAIR-06); the app keeps its own device socket alongside. On connect each joins its own room `companion:{authSessionId}` (and `auth:{authSessionId}` for revocation) only. Once bound it emits `companion:signal` for its session; the server relays each one, tagged with the sending `companionId`, directly to the session host's connection (`hostConnectionId`), never to other companions, other tabs or back to the sender. The token outlives the bind window (up to `COMPANION_MAX_HOURS`); the auth session row is checked on every connection, so a revoked, expired, unbound-past-window, ended-session or removed-phone companion is rejected with `FORBIDDEN`.
- Hand calibration exchange (BR-MON-22, FR-ATT-15), before and after binding: `companion:hand-profile` from a web socket of the same user (after binding: only from the session host socket) is delivered only to `companion:{authSessionId}` of the addressed `companionId` (the companion's `AuthSession` id, also sent in `companion:status`), as is `companion:bound`; `companion:calibration` from a companion goes, tagged with its `companionId`, only to its user's **web** sockets before binding and only to the session host after binding — never to other companions. Hand profiles and check resets are accepted from `WEB` sockets only and carry the addressed `companionId`. Payloads carry calibration numbers, `algorithmVersion` and a device label only.
- Companion Offers (BR-PAIR-06): `companion:offer` is delivered to the user's `ANDROID` sockets through the per-client-type room `client:{userId}:ANDROID` (FCM for devices without a socket arrives with M8-02); `companion:offer-closed` goes to the user's `ANDROID` and `WEB` sockets.
- `companion:check-reset` from the session host socket is delivered only to `companion:{authSessionId}` of the addressed companion; the host sends it whenever the companion's hand session check window must restart (BR-MON-23). It is small and idempotent, so it is not rate-limited.

## 3. Rooms

| Room                           | Members                                                                               | Joined                                          |
| ------------------------------ | ------------------------------------------------------------------------------------- | ----------------------------------------------- |
| `user:{userId}`                | Every authenticated socket of the user (not companions)                               | Automatically on connect                        |
| `client:{userId}:{clientType}` | The user's sockets of one client type (`WEB`, `ANDROID`, `EXTENSION`; not companions) | Automatically on connect                        |
| `session:{sessionId}`          | Host socket (companion signals are relayed to its connection, not to this room)       | Host on `session:host`                          |
| `companion:{authSessionId}`    | One camera companion socket                                                           | Automatically on connect (companion token)      |
| `room:{roomId}` (P4)           | Sockets of current study-room participants                                            | On join API success (server-side `socketsJoin`) |

Clients never choose rooms directly except via validated events (`session:host`).

## 4. Event Conventions

- Names: `<domain>:<action>` in kebab-case (`session:updated`, `enforcement:state`, `ai-job:updated`).
- Every payload has a Zod schema in `packages/schemas/src/realtime/` and is registered in `packages/contracts/src/realtime/events.ts`:

```ts
export const serverToClientEvents = {
  'session:updated': FocusSessionStateSchema,
  'session:ended': SessionEndedEventSchema,
  // …
} as const;
export const clientToServerEvents = {
  'session:host': SessionHostEventSchema,
  'session:heartbeat': SessionHeartbeatEventSchema,
  // …
} as const;
export type ServerToClientEvents = {
  [K in keyof typeof serverToClientEvents]: (p: z.infer<(typeof serverToClientEvents)[K]>) => void;
};
export type ClientToServerEvents = {/* same pattern, with optional ack callback */};
```

- The server validates every inbound payload with its schema; invalid payloads are dropped and logged at `warn` with the event name only.
- Server emits go through `RealtimeEmitter` (typed): `emitter.toUser(userId, 'session:updated', payload)`; never call `server.to(...).emit` directly in feature modules.
- Realtime events are **notifications of change**, not a source of truth. Clients that miss events (reconnect) must re-fetch state via REST (`GET /focus-sessions/active`, `GET /enforcement/state`, …). On `connect`, clients always re-fetch.
- Inbound rate limits: `session:heartbeat` ≤ 1/5 s, `companion:signal` ≤ 2/s (sent on change + heartbeat, FR-ATT-09; the limit only drops flapping), `companion:calibration` and `companion:hand-profile` ≤ 1 per `COMPANION_CALIBRATION_MIN_INTERVAL_SECONDS` per direction — these two are **not dropped**: the server keeps the latest pending message and delivers it when the interval ends (last write wins), `extension:active-tab` ≤ 2/s, `enforcement:ack` ≤ 5/s per socket; excess dropped.

Keep `extension:active-tab` domain-only. Use a transient, authenticated, owner/host/installation-bound eligibility signal without site identity on exclusion. Any on-demand context exchange is correlated to one eligible live request and tab/share generation, never a room event, offline queue, durable stream or replay. Discard on timeout/revoke/navigation; settle concrete wire schemas before implementation.

For browser tab signals validate the authenticated device, owner, host binding, SCREEN selection, consent and active focus interval. On last-socket loss the authoritative session pause is published through the existing session state path (BR-SCR-11).

**P2 pickup (gated design).** Validate the Android auth session, nonrevoked installation, selected device/owner, explicit opt-in, desktop host/session binding, allowed phase, sequence and freshness. Relay only eligible onset/clear with the minimum timing/freshness information directly to that host. No user/session-room fan-out, camera token, FCM, package identity, raw sensor readings, payload logs or persistent/offline queue. During violation auto-pause only recovery is accepted. Drop duplicate, stale, out-of-order and old-binding input; after reconnect require fresh evidence. The relay is not a violation or a timer command.

## 5. Event Catalog

| Event                                                                                                                    | Dir                                                                   | Phase                                           | Spec                 |
| ------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------- | ----------------------------------------------- | -------------------- |
| `session:host`, `session:heartbeat`                                                                                      | C→S                                                                   | P1                                              | focus-sessions       |
| `session:updated`, `session:ended`                                                                                       | S→C                                                                   | P1                                              | focus-sessions       |
| `companion:signal`                                                                                                       | C→S (companion) → host                                                | P1                                              | attention-monitoring |
| `companion:calibration`                                                                                                  | C→S (companion) → user's web sockets (unbound) / session host (bound) | P1                                              | attention-monitoring |
| `companion:hand-profile`                                                                                                 | C→S (host) → companion                                                | P1                                              | attention-monitoring |
| `companion:check-reset`                                                                                                  | C→S (host) → companion                                                | P1                                              | attention-monitoring |
| `companion:status`, `companion:bound`                                                                                    | S→C                                                                   | P1                                              | device-pairing       |
| `companion:offer`, `companion:offer-closed`                                                                              | S→C (Android sockets; `offer-closed` also web)                        | P1                                              | device-pairing       |
| `user:updated`                                                                                                           | S→C                                                                   | P1                                              | users                |
| `notification:created`                                                                                                   | S→C                                                                   | P1                                              | notifications        |
| `pairing:claimed`, `device:presence`                                                                                     | S→C                                                                   | P1                                              | device-pairing       |
| `extension:active-tab`                                                                                                   | C→S → bound host only (never fan out to the session room)             | P1                                              | screen-monitoring    |
| `enforcement:state`, `enforcement:device-status`                                                                         | S→C                                                                   | P1 browser / P1 Android (`FEATURE_ENFORCEMENT`) | enforcement          |
| `enforcement:ack`                                                                                                        | C→S                                                                   | P1 browser / P1 Android (`FEATURE_ENFORCEMENT`) | enforcement          |
| `calendar:updated`                                                                                                       | S→C                                                                   | P1                                              | calendar             |
| `ai-job:updated`, `large-task:updated`                                                                                   | S→C                                                                   | P3                                              | planner              |
| `room:state`, `room:timer`, `room:participant-joined`, `room:participant-left`, `room:participant-status`, `room:closed` | S→C                                                                   | P4                                              | social               |

P3 reuses the existing owner-room invalidations. Import preview, cancellation, stale commit and duplicate-only retry emit nothing. After a nonempty commit send one `calendar:updated` for the affected range, not one event per occurrence. Stage/date/membership changes use `large-task:updated` and invalidate affected displayed marker/block ranges as applicable; actual rebalancing emits the existing calendar notification. OCR/analysis status uses `ai-job:updated` with IDs/status only. No new broadcast, new event type, raw timetable, source document, OCR text or prompt payload.

Adding an event: (1) schema in `packages/schemas/src/realtime/`, (2) register in `events.ts`, (3) add a row here and in the feature spec, (4) regenerate OpenAPI (for Kotlin models), (5) tests for server validation.

P2 candidate (not registered): `android:pickup`, paired Android → API → bound desktop host only. Do not add a public schema, capability or handler until the PRV-05 pickup review and [ADR 0024](../adr/0024-android-pickup-runtime.md) settle the contract. The P1 camera/browser channels are unchanged.

## 6. Kotlin Models for Realtime Payloads

`apps/api/src/openapi.ts` adds every schema from `serverToClientEvents`/`clientToServerEvents` into `components.schemas` under the name `Realtime<PascalEventName>` (e.g. `RealtimeSessionUpdated`) with `x-fokuslah-realtime: "session:updated"`. The Kotlin generator then emits data classes; Android decodes socket JSON with kotlinx.serialization into those classes.

## 7. Presence

Online state per device/user is tracked in Redis (`presence:{userId}` hash of socketId → deviceId/clientType with TTL refresh on heartbeat). `device:presence` is emitted on the first connect/last disconnect of a device.
