# Feature: Device Pairing & Device Registry

| Phase                                                                                                                             | Domain keys | Depends on           | Rules                                                                         |
| --------------------------------------------------------------------------------------------------------------------------------- | ----------- | -------------------- | ----------------------------------------------------------------------------- |
| P1 (Companion Offers, browser and Android registry, presence and revocation; Android lockdown codes behind `FEATURE_ENFORCEMENT`) | `devices`   | auth, focus-sessions | BR-PAIR-*, BR-ENF-10, [user-journeys.md Step 2A](../product/user-journeys.md) |

## 1. Purpose

Link the user's Android phone to a focus session as the camera companion through Companion Offers, issue short-lived lockdown QR codes, and keep a registry of long-lived enforcing devices (browser extensions, Android phones) with presence status.

## 2. Scope

**In:** Companion Offers (create, deliver, accept, cancel, expire), Android and extension self-registration after sign-in, lockdown pairing codes (create, display as QR, regenerate, claim; behind `FEATURE_ENFORCEMENT`), device list/rename/revoke, presence (online/offline), FCM token registration.
**Out:** iOS app, pairing without an account, multiple accounts per device, the browser camera companion page (backup plan, not built; CR-0010).

## 3. User Flows

1. **Camera companion (Android app):** in `/focus/prepare` (before the session exists) → "Use phone camera" → `POST /companion-offers {}` → the server sends `companion:offer` to the user's registered Android devices (socket, or an FCM data message when the app is in the background; BR-PAIR-06) and the host shows "Waiting for your phone…" with a countdown → each phone shows "Use this phone as hand detection" → the user taps it on one phone → `POST /companion-offers/:id/accept` from that Android client → companion token → the app opens its companion socket → host receives `companion:status {connected: true}`; the host and the other phones receive `companion:offer-closed` → host sends the chosen phone calibration profile (`companion:hand-profile`) or the user calibrates hands on the phone and may save the result as a named profile (BR-MON-22; without a usable calibration, hand-idle detection stays off, BR-MON-15) → session starts and the server **binds** the companion auth session to the new focus session (`companion:bound`). If the offer was made for an active session (re-offer after the companion disconnected), the companion is bound to it immediately. An unbound companion that is not bound within `COMPANION_BIND_WINDOW_MINUTES` is revoked. If no phone accepts before the offer expires, the host offers "Ask again" or "Continue without hand detection".
2. **Android registration:** the user signs in on the Android app → the app calls `POST /devices` with its installation id and device info (BR-PAIR-04) → the `Device` is created or re-activated → `device:presence` → the desktop device list shows the phone; permissions and allowlist steps continue on the phone (enforcement.md).
3. **Manual lockdown (behind `FEATURE_ENFORCEMENT`):** when Android does not ack (BR-ENF-10), host shows a QR `fokuslah://lockdown?code=…` → phone scans → forced sync + ack.
4. **Devices page** (`/settings/devices`): list with type icon, name, platform, version, online dot, last seen, capabilities; rename; remove (revokes the device's auth session).

For a SCREEN host, associate its authenticated browser installation with that session. Publish last-socket loss to the session state machine (BR-SCR-11); other installations of the owner cannot satisfy readiness. Android registration, presence and Companion Offers are core P1; Android enforcement and lockdown codes stay behind `FEATURE_ENFORCEMENT`.

## 4. Functional Requirements

| ID        | Requirement                                                                                                                                                                                                                                                                                                                                                                                         |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FR-DEV-01 | Codes per BR-PAIR-01; QR rendered client-side (library `qrcode` — minimal addition) from the URL returned by the API.                                                                                                                                                                                                                                                                               |
| FR-DEV-02 | Claim validates code hash, expiry, consumption, purpose-specific rules (BR-PAIR-05) atomically (`UPDATE … WHERE consumed_at IS NULL RETURNING`).                                                                                                                                                                                                                                                    |
| FR-DEV-03 | Accepting a Companion Offer (FR-DEV-10) returns `{ accessToken, sessionId, expiresAt }` (no refresh token; after expiry the host makes a new offer).                                                                                                                                                                                                                                                |
| FR-DEV-04 | Android registration (BR-PAIR-04): after sign-in the app calls `POST /devices` with `{ type: ANDROID, platform: ANDROID, installationId, name, appVersion, osVersion, fcmToken? }`; returns `Device`. One device record per (user, Android installation id); registering the same installation again re-activates the record.                                                                       |
| FR-DEV-05 | Extension registration (P1): after login the extension calls `POST /devices` with `{ type: BROWSER_EXTENSION, platform: CHROME                                                                                                                                                                                                                                                                      | FIREFOX, name, appVersion }`; idempotent by installation id stored in extension local storage. |
| FR-DEV-06 | Presence: a device is online while it has ≥ 1 authenticated socket; `device:presence` events emitted on change; `lastSeenAt` updated on disconnect and every 5 min while connected.                                                                                                                                                                                                                 |
| FR-DEV-07 | Revoking a device revokes its auth session, disconnects its sockets, clears `fcmToken`, and removes it from enforcement acknowledgments.                                                                                                                                                                                                                                                            |
| FR-DEV-08 | Max 10 active devices per user.                                                                                                                                                                                                                                                                                                                                                                     |
| FR-DEV-09 | Companion Offers (BR-PAIR-06): `POST /companion-offers` `{ focusSessionId? }` (if given, the user's active session) creates an offer and closes any open one with `SUPERSEDED`; `DELETE /companion-offers/:id` closes it with `CANCELLED`; an offer past `COMPANION_OFFER_TTL_SECONDS` is closed with `EXPIRED` when next read or by the retention job. Every close emits `companion:offer-closed`. |
| FR-DEV-10 | `POST /companion-offers/:id/accept` from an Android client of the same user closes the offer atomically (`UPDATE … WHERE closed_reason IS NULL AND expires_at > now() RETURNING`), creates the companion `AuthSession` with `deviceId`, and returns the FR-DEV-03 result; the app then connects a second socket with the companion token.                                                           |

## 5. Data

`PairingCode`, `CompanionOffer`, `Device`, `AuthSession` — [domain-model.md](../business/domain-model.md) §2.5, §4.3, §4.4, §7.1.

## 6. API

| Method & path                       | Auth                                           | Request                                                                   | Response                       | Errors                                                                                                             |
| ----------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| `POST /pairing-codes`               | User                                           | `CreatePairingCodeSchema` `{ purpose: ANDROID_LOCKDOWN, focusSessionId }` | `201 { code, url, expiresAt }` | `SESSION_NOT_FOUND`, `FEATURE_DISABLED` (while `FEATURE_ENFORCEMENT` is off), `VALIDATION_FAILED` (other purposes) |
| `POST /pairing-codes/claim`         | Android client auth                            | `ClaimPairingCodeSchema`                                                  | `Device`                       | `PAIRING_CODE_INVALID`, `PAIRING_ACCOUNT_MISMATCH`, `RATE_LIMITED`                                                 |
| `POST /companion-offers`            | User (web)                                     | `CreateCompanionOfferSchema` `{ focusSessionId? }`                        | `201 CompanionOffer`           | `SESSION_NOT_FOUND`                                                                                                |
| `POST /companion-offers/:id/accept` | Android client of the same user                | —                                                                         | `CompanionClaimResult`         | `COMPANION_OFFER_NOT_FOUND`, `COMPANION_OFFER_CLOSED`                                                              |
| `DELETE /companion-offers/:id`      | User                                           | —                                                                         | `204`                          | `COMPANION_OFFER_NOT_FOUND`                                                                                        |
| `GET /devices`                      | User                                           | —                                                                         | `DeviceWithPresence[]`         | —                                                                                                                  |
| `POST /devices`                     | User (extension or Android client)             | `RegisterDeviceSchema`                                                    | `201 Device`                   | `DEVICE_LIMIT`                                                                                                     |
| `PATCH /devices/:id`                | User (owner; the device itself for `fcmToken`) | `UpdateDeviceSchema` (`name`, `fcmToken`, `appVersion`)                   | `Device`                       | `DEVICE_NOT_FOUND`                                                                                                 |
| `DELETE /devices/:id`               | User                                           | —                                                                         | `204`                          | `DEVICE_NOT_FOUND`                                                                                                 |

## 7. Realtime Events

| Event                    | Direction                                         | Payload                                                                                       |
| ------------------------ | ------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `pairing:claimed`        | S → user's clients                                | `{ purpose, deviceId?, focusSessionId? }`                                                     |
| `device:presence`        | S → user's clients                                | `{ deviceId, online, lastSeenAt }`                                                            |
| `companion:status`       | S → host                                          | `{ sessionId: uuid \| null, companionId, connected }`                                         |
| `companion:bound`        | S → companion                                     | `{ sessionId }`                                                                               |
| `companion:offer`        | S → user's Android device sockets                 | `{ offerId, expiresAt, focusSessionId: uuid \| null }`                                        |
| `companion:offer-closed` | S → user's Android device sockets and web sockets | `{ offerId, reason: ACCEPTED \| CANCELLED \| EXPIRED \| SUPERSEDED, deviceId: uuid \| null }` |

## 8. UI

`/settings/devices`; the "Waiting for your phone…" dialog in `/focus/prepare` (countdown, "Ask again", "Cancel", "Continue without hand detection"); lockdown warning banner with QR (behind `FEATURE_ENFORCEMENT`). The Android offer prompt is specified in [android-app.md](./android-app.md).

## 9. Platform Notes

Android: the offer prompt is a heads-up notification raised from the FCM data message, or an in-app sheet when the app is open; CameraX + ML Kit barcode scanning for the lockdown QR; deep link `fokuslah://lockdown` registered in the manifest; scanning with the system camera opens the app via the deep link.

## 10. Acceptance Criteria

| ID        | Criterion                                                                                                                                                                                                                                     |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-DEV-01 | A code claimed after 121 s returns 410 `PAIRING_CODE_INVALID`.                                                                                                                                                                                |
| AC-DEV-02 | Two concurrent claims of one code: exactly one succeeds.                                                                                                                                                                                      |
| AC-DEV-03 | An Android client logged in as user B claiming user A's code gets 403 `PAIRING_ACCOUNT_MISMATCH`.                                                                                                                                             |
| AC-DEV-04 | The companion token cannot call `GET /users/me` (403) and stops working when the session ends.                                                                                                                                                |
| AC-DEV-05 | Creating a 6th code invalidates the oldest unconsumed one.                                                                                                                                                                                    |
| AC-DEV-06 | Removing a device disconnects its socket within 2 s and its refresh token is rejected.                                                                                                                                                        |
| AC-DEV-07 | 11 claim attempts in one minute from one IP → the 11th returns 429.                                                                                                                                                                           |
| AC-DEV-08 | Two Android devices of one user accept the same offer concurrently: exactly one receives a companion token; the other gets 409 `COMPANION_OFFER_CLOSED`; the host and both devices receive `companion:offer-closed` with reason `ACCEPTED`.   |
| AC-DEV-09 | Accepting another user's offer returns 404 `COMPANION_OFFER_NOT_FOUND`; accepting after `COMPANION_OFFER_TTL_SECONDS` or after cancellation returns 409 `COMPANION_OFFER_CLOSED`; creating a new offer closes the open one with `SUPERSEDED`. |

## 11. Test Requirements

Unit: code generation alphabet/length, hashing. API e2e: AC-DEV-01…09 (concurrency tests with `Promise.all`). Realtime e2e: offer delivery and closing with scripted socket clients for one web and two Android sockets.
