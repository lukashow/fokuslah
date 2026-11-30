# ADR 0016: Web Push (VAPID) and Firebase Cloud Messaging

## Context

Notifications must reach users outside the open app, and the Android companion must be woken to apply enforcement changes promptly.

## Decision

Use standard Web Push with VAPID (`web-push` library) for the PWA and Firebase Cloud Messaging (`firebase-admin`) for Android, including silent data messages for enforcement sync. Transactional email uses Nodemailer over SMTP (Mailpit in development).

## Consequences

- A Firebase project is required (credentials as secrets).
- Push payloads contain no personal content (business/notifications.md NR-06).

## Alternatives Considered

- **Android persistent socket in a foreground service only:** Avoids Firebase but drains battery and is unreliable under Doze.
