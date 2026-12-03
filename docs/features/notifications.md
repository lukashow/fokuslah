# Feature: Notifications

| Phase                             | Domain keys     | Depends on  | Rules                                                                                                           |
| --------------------------------- | --------------- | ----------- | --------------------------------------------------------------------------------------------------------------- |
| P1 (in-app, Web Push, email, FCM) | `notifications` | auth, users | [business/notifications.md](../business/notifications.md) (NR-*), [ADR 0016](../adr/0016-push-notifications.md) |

## 1. Purpose

Deliver product notifications through in-app center, Web Push (PWA), Android push (FCM) and transactional email, honoring user preferences, Do-Not-Disturb during focus, and throttling.

## 2. Scope

**In:** `NotificationService.notify()` API for other modules, in-app notification center, unread badge, mark read, Web Push subscription management, FCM token registration (Android, P1), email sending (templates in 3 locales), DND deferral, throttling, preferences.
**Out:** marketing email, SMS, notification digests.

## 3. Flows

1. Any module calls `notificationService.notify({ userId, type, params, dedupeKey })`.
2. Service checks dedupe (NR-02) → resolves enabled channels from preferences and criticality → creates the in-app record if `IN_APP` → emits `notification:created` → for push channels checks DND (NR-03) and throttle (NR-04) → enqueues `push` / `email` jobs or stores deferred items in `notification_deferrals` (Redis sorted set keyed by user) flushed on `session:updated` leaving a focus interval.
3. Web client: bell icon with unread count; dropdown with latest 20; `/notifications` full list; clicking navigates to `deepLink`.

## 4. Functional Requirements

| ID        | Requirement                                                                                                                                                                                                                                                                                              |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FR-NTF-01 | `notify()` is the only way to create notifications; modules never write the table or call push/email directly.                                                                                                                                                                                           |
| FR-NTF-02 | Notification types, criticality, default channels and dedupe keys exactly as in business/notifications.md §2; defined once in `packages/shared/src/constants/notification-types.ts` with `titleKey`, `bodyKey`, `deepLink` template.                                                                     |
| FR-NTF-03 | Web Push: VAPID keys from env; subscription via service worker `pushManager.subscribe`; server sends with the `web-push` library; TTL 1 h for normal, 24 h for critical; payload `{ title, body, deepLink, tag }` per NR-06.                                                                             |
| FR-NTF-04 | Android (P1): device's `fcmToken` registered via `PATCH /devices/:id`; user-visible pushes via FCM notification messages; enforcement sync and Companion Offers use data-only high-priority messages (`type: ENFORCEMENT_SYNC`; `type: COMPANION_OFFER` with `{ offerId, expiresAt }`; no user content). |
| FR-NTF-05 | Email: Nodemailer over SMTP (`SMTP_URL`), sender `MAIL_FROM`; templates in `apps/api/src/modules/notifications/email-templates/{type}.{locale}.ts` returning `{ subject, html, text }`; links use `WEB_APP_URL`. Dev uses Mailpit.                                                                       |
| FR-NTF-06 | In-app list: newest first, paginated; `unreadCount` endpoint cached per user in Redis, invalidated on change.                                                                                                                                                                                            |
| FR-NTF-07 | When DND defers items, at the end of the focus interval they are delivered in creation order, still subject to throttling. Deferred items older than 12 h are dropped from push (still in-app).                                                                                                          |

## 5. Data

`Notification`, `PushSubscription`, `Device.fcmToken` — [domain-model.md §6](../business/domain-model.md#6-notifications-phase-1).

## 6. API

| Method & path                              | Request                                                                 | Response                          | Errors                        |
| ------------------------------------------ | ----------------------------------------------------------------------- | --------------------------------- | ----------------------------- |
| `GET /notifications`                       | `page`, `limit`, `unreadOnly?`                                          | `Paginated<Notification>`         | —                             |
| `GET /notifications/unread-count`          | —                                                                       | `{ count }`                       | —                             |
| `POST /notifications/:id/read`             | —                                                                       | `204`                             | `NOTIFICATION_NOT_FOUND`      |
| `POST /notifications/read-all`             | —                                                                       | `204`                             | —                             |
| `POST /push-subscriptions`                 | `CreatePushSubscriptionSchema` (`endpoint`, `keys.p256dh`, `keys.auth`) | `201 { id }` (upsert by endpoint) | —                             |
| `DELETE /push-subscriptions/:id`           | —                                                                       | `204`                             | `PUSH_SUBSCRIPTION_NOT_FOUND` |
| `GET /push-subscriptions/vapid-public-key` | Public                                                                  | `{ key }`                         | —                             |

## 7. Realtime Events

`notification:created` (S→C, to `user:{id}`): `NotificationSchema`. Clients show a toast unless in a focus interval (NR-03) and update the badge.

## 8. UI

Header bell + dropdown; `/notifications`; settings at `/settings/notifications` (users feature). Service worker `apps/web/app/sw.ts` → built to `/sw.js` handles `push` (show notification) and `notificationclick` (focus/open deep link).

## 9. Platform Notes

Extension: no push; shows unread count badge on the toolbar icon (`browser.action.setBadgeText`) via `notification:created`. Android: FCM service shows notifications in channel `general`; enforcement sync channel is silent.

## 10. Acceptance Criteria

| ID        | Criterion                                                                                                                                                |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-NTF-01 | Achieving the daily goal twice in a day creates one notification.                                                                                        |
| AC-NTF-02 | A `GOAL_ACHIEVED` created during a running focus phase produces no push until the session pauses, breaks, or ends; the in-app record exists immediately. |
| AC-NTF-03 | The 4th normal push within 4 hours is not sent but exists in-app.                                                                                        |
| AC-NTF-04 | Disabling `GOAL_ACHIEVED` → `WEB_PUSH` prevents web push but in-app still works.                                                                         |
| AC-NTF-05 | A web push subscription returning 410 is deleted.                                                                                                        |
| AC-NTF-06 | Verification email renders in the user's locale (ms user gets Malay subject).                                                                            |
| AC-NTF-07 | Push and email payloads contain no task titles, planning project names, or metrics (snapshot test of payload builder).                                         |

## 11. Test Requirements

Unit: channel resolution, DND/throttle decisions (pure functions with injected clock). API e2e: AC-NTF-01…06 (web-push sender mocked; Mailpit API for email). Template snapshot tests for every type × locale. NR-02 claim for row-less deliveries: unit-tested with the injected clock, plus e2e for a push-only delivery with `IN_APP` disabled.
