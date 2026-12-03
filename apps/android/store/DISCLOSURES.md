# Play Store Policy Disclosures — Fokuslah!

Reference for the Play Console declarations required by Google Play policies.
Each section maps to a form in the Play Console.

---

## 1. Foreground Service — Camera (`FOREGROUND_SERVICE_CAMERA`)

**Service:** `CameraCompanionService`
**Type:** `camera`

### Use case

The camera foreground service runs while the user has accepted a Companion
Offer from their desktop focus session. It keeps the phone's rear camera
active so the on-device MediaPipe hand detector can process frames in real
time and report hand-activity state (working / idle / phone-in-hand) back to
the desktop session via a companion socket.

The `CAMERA` permission is also used for one-time lockdown QR code scanning
(on-device ML Kit barcode recognition, no image transmitted).

### Why a foreground service

CameraX requires an active lifecycle owner. Without a foreground service the
camera is released when the app moves to the background, which breaks the
companion session. The foreground service with an ongoing notification
("Hand detection active — Stop") keeps the camera pipeline alive and gives
the user a visible, one-tap way to stop it.

### Data handling

- Camera frames are processed entirely on-device by MediaPipe Tasks Vision.
- No image, bitmap, or landmark data is transmitted, stored, or logged.
- Only derived state strings (`WORKING`, `IDLE`, `NO_HANDS`, `PHONE_IN_HAND`)
  and numeric calibration thresholds are sent to the host via the companion
  WebSocket.

### User control

- The user explicitly accepts a Companion Offer before the service starts.
- An ongoing notification with a Stop action is always visible.
- Stopping the companion from the notification, the in-app button, or the
  desktop host immediately releases the camera and stops the service.

---

## 2. Accessibility Service (`BIND_ACCESSIBILITY_SERVICE`)

**Service:** `FokuslahAccessibilityService`
**Config:** `xml/accessibility_service_config.xml` — `typeWindowStateChanged` only

### Declared use (Play Console form)

**Core functionality:** App blocking during focus sessions.

Fokuslah! uses the Accessibility Service API solely to detect which app
package is in the foreground during an active focus or daily lock so that
blocked apps can be redirected to the focus block screen.

### What the service does NOT do

- Does not read screen text, passwords, messages, or personal content.
- Does not perform actions on behalf of the user (no clicks, no gestures).
- Does not capture screenshots or screen recordings.
- Does not send app-usage data to third parties.

### Prominent in-app disclosure

Before requesting the Accessibility Service permission, the app shows a
full-screen disclosure dialog (`disclosure_accessibility_title` /
`disclosure_accessibility_body` in `strings.xml`) that the user must
acknowledge by tapping "Continue to settings".

---

## 3. Notification Listener (`BIND_NOTIFICATION_LISTENER_SERVICE`)

**Service:** `FokuslahNotificationListener`

### Declared use (Play Console form)

**Core functionality:** Notification snoozing during focus lock.

Fokuslah! uses Notification Access solely to snooze non-exempt notifications
via Android's `snoozeNotification` API during an active focus lock.

### What the service does NOT do

- Does not read notification content (title, text, images, extras).
- Does not cancel or repost notifications.
- Does not create summary or count notifications.
- Does not persist notification keys or history.
- Does not override Android sound, channel, or DND settings.

### Automatic release

When focus lock ends (session end, emergency unlock, `validUntil` expiry),
the service stops issuing or renewing snoozes. Android returns the original
notifications on its own schedule.

### Prominent in-app disclosure

Before requesting Notification Access, the app shows a full-screen disclosure
dialog (`disclosure_notification_title` / `disclosure_notification_body` in
`strings.xml`) that the user must acknowledge by tapping "Continue to
settings".

---

## 4. Data Safety

| Data type                | Collected | Shared | Purpose              | Notes                                                   |
| ------------------------ | --------- | ------ | -------------------- | ------------------------------------------------------- |
| Email address            | Yes       | No     | Account, auth        | Entered by user at login                                |
| Device identifiers       | Yes       | No     | Device management    | App-generated installation UUID and FCM push token; Android model for deviceLabel |
| App interactions         | Yes       | No     | App blocking         | Foreground package name detected locally; blocked-app intercepts (package + timestamp, deduplicated per 60 s) sent to Fokuslah server via `POST /enforcement/intercepts`; user-configured allowlist rules synced via `PUT /android-app-rules`. No third-party sharing; no full installed-app inventory sent. |
| Photos / videos (camera) | No        | No     | —                    | Frames processed on-device; never stored or transmitted  |
| Notification metadata    | No        | No     | —                    | Only package name used to decide snooze; no content read |
| Approximate location     | No        | No     | —                    | Not requested                                           |
| Precise location         | No        | No     | —                    | Not requested                                           |

### Encryption

- Data in transit: HTTPS/TLS for all API calls; WSS for WebSocket.
- Data at rest: Tokens encrypted with Tink AEAD backed by Android Keystore.

### Deletion

Users can delete their account and all associated data from the web app
(Settings → Delete account). The Android app's local DataStore and Room
database are cleared on logout.

---

## 5. `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`

**Play Store category:** Permitted (focus/productivity tool).

Requested via an explained in-app prompt, not at install. The user may
decline; the app continues to function. The exemption improves reliability
of the enforcement sync WorkManager job and companion foreground service on
devices with aggressive power-saving (OEM kill policies).
