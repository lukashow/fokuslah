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
- Registered extension sockets send `requireRegisteredDevice: true` in the handshake. Registration is resolved from the signed owner's auth session before the connection completes. The extension closes its previous socket only after the replacement connects; device presence stays online until the last authenticated device socket leaves (FR-DEV-06).
- Camera companion sockets use the companion token, issued to the user's Android app when it accepts a Companion Offer (BR-PAIR-06); the app keeps its own device socket alongside. On connect each joins its own room `companion:{authSessionId}` (and `auth:{authSessionId}` for revocation) only. Once bound it emits `companion:signal` for its session; the server relays each one, tagged with the sending `companionId`, directly to the session host's connection (`hostConnectionId`), never to other companions, other tabs or back to the sender. The token outlives the bind window (up to `COMPANION_MAX_HOURS`); the auth session row is checked on every connection, so a revoked, expired, unbound-past-window, ended-session or removed-phone companion is rejected with `FORBIDDEN`.
- Hand calibration exchange (BR-MON-22, FR-ATT-15), before and after binding: `companion:hand-profile` from a web socket of the same user (after binding: only from the session host socket) is delivered only to `companion:{authSessionId}` of the addressed `companionId` (the companion's `AuthSession` id, also sent in `companion:status`), as is `companion:bound`; `companion:calibration` from a companion goes, tagged with its `companionId`, only to its user's **web** sockets before binding and only to the session host after binding — never to other companions. Hand profiles and check resets are accepted from `WEB` sockets only and carry the addressed `companionId`. Payloads carry calibration numbers, `algorithmVersion` and a device label only.
- Companion Offers (BR-PAIR-06): `companion:offer` is delivered to the user's `ANDROID` sockets through the per-client-type room `client:{userId}:ANDROID` (FCM for devices without a socket arrives with M8-02); `companion:offer-closed` goes to the user's `ANDROID` and `WEB` sockets.
- `companion:check-reset` from the session host socket is delivered only to `companion:{authSessionId}` of the addressed companion; the host sends it whenever the companion's hand session check window must restart (BR-MON-23). It is small and idempotent, so it is not rate-limited.

## 3. Rooms

| Room                           | Members                                                                               | Joined                                          |
| ------------------------------ | ------------------------------------------------------------------------------------- | ----------------------------------------------- |
| `user:{userId}`                | Every authenticated socket of the user (not companions)                               | Automatically on connect                        |
| `client:{userId}:{clientType}` | The user's sockets of one client type (`WEB`, `ANDROID`, `EXTENSION`; not companions) | Automatically on connect                        |
| `device:{deviceId}`             | Authenticated sockets for the registered device                                    | Automatically after owner-scoped auth-session lookup |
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
- Inbound rate limits (CR-0021: every gateway socket is authenticated, so these budgets are doubled for the connected user — `companion:signal` ≤ 4/s, `extension:active-tab` ≤ 4/s, `enforcement:ack` ≤ 10/s, calibration/hand-profile interval 2.5 s): `session:heartbeat` ≤ 1/5 s (protocol floor, not doubled), `companion:signal` ≤ 4/s (sent on change + heartbeat, FR-ATT-09; the limit only drops flapping), `companion:calibration` and `companion:hand-profile` ≤ 1 per 2.5 s per direction — these two are **not dropped**: the server keeps the latest pending message and delivers it when the interval ends (last write wins), `extension:active-tab` ≤ 4/s, `enforcement:ack` ≤ 10/s per socket; excess dropped. WebSocket connections themselves are never throttled.

Keep `extension:active-tab` domain-only. A redacted context is **not** an active-tab event. Both are unicast, never user/session room broadcasts. Extension-bound SCREEN uses the following M7-04 private exchange; the schemas are in [binding.schema.ts](../../packages/schemas/src/screen-monitoring/binding.schema.ts).

| Direction                                                        | Event                                              | Meaning                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ---------------------------------------------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Web → server / extension → server                                | `screen:pair` / `extension:pair`                   | The host generates a random one-use challenge on the exact first-party focus setup/session URL fragment. Only a registered extension that sees that tab may claim it. The server matches the signed principals' owner, verifies both live sockets, expires the challenge after 30 seconds and consumes it atomically. No login credentials, new permissions or content script. Remove the fragment on confirmation, timeout or exit. |
| Extension → server / server → extension                          | `extension:presence` / `screen:bound`              | Verify the device against its signed extension auth session. Count authenticated sockets per installation, not per owner. Bind one host exclusively; two different browser installations are not interchangeable.                                                                                                                                                                                                                    |
| Extension → server → web                                         | `extension:privacy` / `screen:status`              | Readiness and a monotonic document generation; report exclusion or unknown without disclosing which page. All consumers invalidate outstanding evidence on change.                                                                                                                                                                                                                                                                   |
| Web → server                                                     | `screen:share`, `screen:refresh`, `screen:release` | Report a live native track, recheck the authoritative session, or release the binding. A live track is not proof that it captures the active browser tab. The extension may release when the host tab closes.                                                                                                                                                                                                                        |
| Server → extension → server → bound web                          | `screen:observe`, `extension:active-tab`           | Enable domain-only signalling for a specific consented SCREEN focus interval. The API rechecks scope before routing to the host socket. No domain from an excluded page.                                                                                                                                                                                                                                                             |
| Web → server → extension                                         | `screen:sample`, `screen:privacy-request`          | Confirm current active-page eligibility before sampling. A lost event, stale generation or unanswered request is not permission to capture. A monitor/window/tab share does not need a CaptureHandle for **base** SCREEN. No protection for unrelated native-window contents is implied.                                                                                                                                             |
| Server → web and extension (private single-use acknowledgements) | `screen:surface-request`, `screen:context-request` | Only for one fresh upload under current separate enrichment consent. Compare independent document proofs for the same request, binding, session and generation. The extension can return only an audited categorical projection. Missing proof, timeout, unknown adapter or mismatch omits enrichment; never fall back to the active tab's origin or title alone.                                                                    |

The API shares only opaque binding/control metadata between processes, never an active-tab domain, URL, title, capture handle or enriched prompt in a Redis record. Supported route patterns are an offline redaction catalog, **not** evidence that a repository/video is public, that a page is nonsensitive, or that a tab was captured. Installation-local private domains override site adapters. Do not request data from a catalog site to determine eligibility.

Start and Resume independently ask both live sockets: `screen:ready-request` confirms installation readiness, while `screen:track-request` confirms the host still has a live native track. The latter is not document proof. A native picker may change the active page; a changed privacy generation alone does not invalidate the choice. Before a tab violation or recovery decision, `screen:sample` also witnesses the exact timestamp of the latest eligible domain event. No second domain or page identity accompanies that witness.

On a server-confirmed last-socket loss, atomically invalidate the binding and enqueue the original cutoff with the installation owner's opaque binding metadata in Redis. Retry the existing idempotent session pause before permitting a restart; do not create a second pause, penalty, user unlock or recovery award. **Durability gate:** retries survive API restarts while Redis retains its data. A full loss of nonpersistent Redis, or loss of all observers before the disconnect is recorded, cannot reconstruct the original cutoff. No new database table is authorized.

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
| `ai-job:updated`, `planning-task:updated`                                                                                | S→C                                                                   | P3                                              | planner              |
| `room:state`, `room:timer`, `room:participant-joined`, `room:participant-left`, `room:participant-status`, `room:closed` | S→C                                                                   | P4                                              | social               |

P3 reuses the existing owner-room invalidations. Import preview, cancellation, stale commit and duplicate-only retry emit nothing. After a nonempty commit send one `calendar:updated` for the affected range, not one event per occurrence. Stage/date/membership changes use `planning-task:updated` and invalidate affected displayed marker/block ranges as applicable; actual rebalancing emits the existing calendar notification. OCR/analysis status uses `ai-job:updated` with IDs/status only. No new broadcast, new event type, raw timetable, source document, OCR text or prompt payload.

Adding an event: (1) schema in `packages/schemas/src/realtime/`, (2) register in `events.ts`, (3) add a row here and in the feature spec, (4) regenerate OpenAPI (for Kotlin models), (5) tests for server validation.

P2 candidate (not registered): `android:pickup`, paired Android → API → bound desktop host only. Do not add a public schema, capability or handler until the PRV-05 pickup review and [ADR 0024](../adr/0024-android-pickup-runtime.md) settle the contract. The P1 camera/browser channels are unchanged.

## 6. Kotlin Models for Realtime Payloads

`apps/api/src/openapi.ts` adds every schema from `serverToClientEvents`/`clientToServerEvents` into `components.schemas` under the name `Realtime<PascalEventName>` (e.g. `RealtimeSessionUpdated`) with `x-fokuslah-realtime: "session:updated"`. The Kotlin generator then emits data classes; Android decodes socket JSON with kotlinx.serialization into those classes.

## 7. Presence

Online state per device/user is tracked in Redis (`presence:{userId}` hash of socketId → deviceId/clientType with TTL refresh on heartbeat). `device:presence` is emitted on the first connect/last disconnect of a device.

`screen:fallback-lease` (web → server) accepts the current per-session disclosure version and an optional existing session ID; ack is a server-generated lease ID or null. Live-track challenges use the issued ID. M4-04 uses a separate server-issued browser-only lease; socket authentication determines the owner and host, and start pins the lease to one session. Serialize issuance with binding claims. Reject a known unhealthy binding, pending claim or loss; an uninitialized or disconnected client reporting MISSING proves nothing. Verify the current live track before start/resume/upload; bind capture generation to the host, invalidate on pause, revocation, host loss and share end. Do not accept an upload-supplied mode or replay a lease for a new session. Browser-only hosts do not subscribe to extension observation or claim a binding. Invalidate stale visual work on Privacy Pause; do not emit a session pause or synthetic recovery. A bound installation loss still pauses once under BR-SCR-11.
