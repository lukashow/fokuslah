# Feature: Device Pairing & Device Registry

| Phase                                                                                                         | Domain keys | Depends on           | Rules                                                                         |
| ------------------------------------------------------------------------------------------------------------- | ----------- | -------------------- | ----------------------------------------------------------------------------- |
| P1 (camera companion codes, browser registry, presence and revocation); P2 (Android pairing and registration) | `devices`   | auth, focus-sessions | BR-PAIR-*, BR-ENF-10, [user-journeys.md Step 2A](../product/user-journeys.md) |

## 1. Purpose

Link secondary clients to a user's account or focus session using short-lived QR codes, and keep a registry of long-lived enforcing devices (browser extensions, Android phones) with presence status.

## 2. Scope

**In:** pairing codes (create, display as QR, regenerate, claim), camera companion linking (P1), Android pairing (P2), manual lockdown QR (P2), device list/rename/revoke, extension self-registration, presence (online/offline), FCM token registration.
**Out:** iOS app, pairing without an account, multiple accounts per device.

## 3. User Flows

1. **Camera companion (P1):** in `/focus/prepare` (before the session exists) → "Use phone camera" → `POST /pairing-codes {purpose: CAMERA_COMPANION}` → QR of `{WEB_APP_URL}/{locale}/companion/camera?code=XXXXXXXX` with 2-min countdown and "Regenerate" → phone opens URL → `POST /pairing-codes/claim` → companion token → socket connects → host receives `companion:status {connected: true}` → user optionally calibrates hands on the phone → session starts and the server **binds** the companion auth session to the new focus session (`companion:bound`). If an active session already exists when the code is created (re-linking mid-session), the code is bound to it immediately. An unbound companion that is not bound within 10 minutes is revoked.
2. **Android pairing (P2):** web `/devices/pair` → `POST /pairing-codes {purpose: ANDROID_PAIRING}` → QR `fokuslah://pair?code=XXXXXXXX` → Android app (logged in; if not, log in first, then continue) scans with camera → `POST /pairing-codes/claim` with device info → confirmation screen on phone ("Link this phone to <email>?") → device created → desktop shows "Pixel 8 connected" and moves to permissions/allowlist steps on phone (enforcement.md).
3. **Manual lockdown (P2):** when Android does not ack (BR-ENF-10), host shows a QR `fokuslah://lockdown?code=…` → phone scans → forced sync + ack.
4. **Devices page** (`/settings/devices`): list with type icon, name, platform, version, online dot, last seen, capabilities; rename; remove (revokes the device's auth session).

For a SCREEN host, associate its authenticated browser installation with that session. Publish last-socket loss to the session state machine (BR-SCR-11); other installations of the owner cannot satisfy readiness. Android devices and pairing purposes retain their P2 gate.

## 4. Functional Requirements

| ID        | Requirement                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FR-DEV-01 | Codes per BR-PAIR-01; QR rendered client-side (library `qrcode` — minimal addition) from the URL returned by the API.                                                                                                                                                                                                                                                                                                                                                   |
| FR-DEV-02 | Claim validates code hash, expiry, consumption, purpose-specific rules (BR-PAIR-03…05) atomically (`UPDATE … WHERE consumed_at IS NULL RETURNING`).                                                                                                                                                                                                                                                                                                                     |
| FR-DEV-03 | Camera companion claim returns `{ accessToken, sessionId, expiresAt }` (no refresh token; companion re-claims with a new code if expired).                                                                                                                                                                                                                                                                                                                              |
| FR-DEV-04 | Android claim body: `{ code, device: { name, platform: ANDROID, appVersion, osVersion, fcmToken? } }`; returns `Device`. One device record per (user, Android installation id); re-pairing the same installation re-activates the record.                                                                                                                                                                                                                               |
| FR-DEV-05 | Extension registration (P1): after login the extension calls `POST /devices` with `{ type: BROWSER_EXTENSION, platform: CHROME                                                                                                                                                                                                                                                                                                                                          | FIREFOX, name, appVersion }`; idempotent by installation id stored in extension local storage. |
| FR-DEV-06 | Presence: a device is online while it has ≥ 1 authenticated socket; `device:presence` events emitted on change; `lastSeenAt` updated on disconnect and every 5 min while connected.                                                                                                                                                                                                                                                                                     |
| FR-DEV-07 | Revoking a device revokes its auth session, disconnects its sockets, clears `fcmToken`, and removes it from enforcement acknowledgments.                                                                                                                                                                                                                                                                                                                                |
| FR-DEV-08 | Max 10 active devices per user.                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| FR-DEV-11 | P2 only after pickup privacy and transport approval: at desktop session setup the owner explicitly opts in and selects one same-owner paired Android installation. Bind it at session creation; process signals only during eligible intervals. Pairing later does not convert a timer-only session. Server checks authenticated client type, owner, session, binding, opt-in, eligible phase, sequence and freshness on every relay; deliver only to its current host. |

## 5. Data

`PairingCode`, `Device`, `AuthSession` — [domain-model.md](../business/domain-model.md) §4.3, §7.1.

## 6. API

| Method & path               | Auth                                                               | Request                                                  | Response                           | Errors                                                                             |
| --------------------------- | ------------------------------------------------------------------ | -------------------------------------------------------- | ---------------------------------- | ---------------------------------------------------------------------------------- |
| `POST /pairing-codes`       | User                                                               | `CreatePairingCodeSchema` `{ purpose, focusSessionId? }` | `201 { code, url, expiresAt }`     | `SESSION_NOT_FOUND`, `FEATURE_DISABLED` (P2 purposes before P2)                    |
| `POST /pairing-codes/claim` | Public for `CAMERA_COMPANION`; Android client auth for `ANDROID_*` | `ClaimPairingCodeSchema`                                 | `CompanionClaimResult` or `Device` | `PAIRING_CODE_INVALID`, `PAIRING_ACCOUNT_MISMATCH`, `RATE_LIMITED`, `DEVICE_LIMIT` |
| `GET /devices`              | User                                                               | —                                                        | `DeviceWithPresence[]`             | —                                                                                  |
| `POST /devices`             | User (extension)                                                   | `RegisterDeviceSchema`                                   | `201 Device`                       | `DEVICE_LIMIT`                                                                     |
| `PATCH /devices/:id`        | User (owner; the device itself for `fcmToken`)                     | `UpdateDeviceSchema` (`name`, `fcmToken`, `appVersion`)  | `Device`                           | `DEVICE_NOT_FOUND`                                                                 |
| `DELETE /devices/:id`       | User                                                               | —                                                        | `204`                              | `DEVICE_NOT_FOUND`                                                                 |

## 7. Realtime Events

| Event              | Direction          | Payload                                   |
| ------------------ | ------------------ | ----------------------------------------- |
| `pairing:claimed`  | S → user's clients | `{ purpose, deviceId?, focusSessionId? }` |
| `device:presence`  | S → user's clients | `{ deviceId, online, lastSeenAt }`        |
| `companion:status` | S → host           | `{ sessionId: uuid \| null, connected }`  |
| `companion:bound`  | S → companion      | `{ sessionId }`                           |

Candidate P2 pickup relay (`android:pickup`) carries transient eligible-onset/clear and freshness only. No account/room broadcast, persistent queue, camera token reuse, FCM pickup or offline replay. Rebinding, revoking the device/consent, ending the session or losing freshness invalidates old evidence; do not invent a penalty. Final wire contract requires separate approval.

## 8. UI

`/settings/devices`, `/devices/pair` (QR, countdown, regenerate, success state), companion QR dialog on the session page, lockdown warning banner with QR (P2). When pickup is cleared for P2, identify the selected phone explicitly, show unavailable state on loss, and allow the owner to disable it without unpairing.

## 9. Platform Notes

Android: CameraX + ML Kit barcode scanning for QR; deep links `fokuslah://pair` and `fokuslah://lockdown` registered in the manifest; scanning with the system camera opens the app via the deep link.

## 10. Acceptance Criteria

| ID        | Criterion                                                                                                                                                                                                                                                                                                                        |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-DEV-01 | A code claimed after 121 s returns 410 `PAIRING_CODE_INVALID`.                                                                                                                                                                                                                                                                   |
| AC-DEV-02 | Two concurrent claims of one code: exactly one succeeds.                                                                                                                                                                                                                                                                         |
| AC-DEV-03 | An Android client logged in as user B claiming user A's code gets 403 `PAIRING_ACCOUNT_MISMATCH`.                                                                                                                                                                                                                                |
| AC-DEV-04 | The companion token cannot call `GET /users/me` (403) and stops working when the session ends.                                                                                                                                                                                                                                   |
| AC-DEV-05 | Creating a 6th code invalidates the oldest unconsumed one.                                                                                                                                                                                                                                                                       |
| AC-DEV-06 | Removing a device disconnects its socket within 2 s and its refresh token is rejected.                                                                                                                                                                                                                                           |
| AC-DEV-07 | 11 claim attempts in one minute from one IP → the 11th returns 429.                                                                                                                                                                                                                                                              |
| AC-DEV-11 | With two paired phones, only the explicitly bound installation can send to the current host. Reject foreign owner, wrong session, camera token, revoked/unbound device, stale/reordered input or replay after reconnect. With the P2 flag off or opt-in absent, none is delivered; no signal reaches other devices or observers. |

## 11. Test Requirements

Unit: code generation alphabet/length, hashing. API e2e: AC-DEV-01…07 (concurrency test with `Promise.all`). Playwright: companion page claim flow with a second browser context emulating a mobile device.
