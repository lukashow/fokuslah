# Feature: Productivity Enforcement (Website, App & Notification Blocking)

| Phase | Domain keys              | Depends on                                                                      | Rules                                                                                                                                 |
| ----- | ------------------------ | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| P2    | `enforcement`, `presets` | focus-sessions, users (goals), devices, screen-monitoring (distraction targets) | BR-ENF-*, BR-MON-12, [architecture/extension.md](../architecture/extension.md), [architecture/android.md](../architecture/android.md) |

## 1. Purpose

Actively reduce distractions by blocking distracting websites (Chrome/Firefox extension) and apps/notifications (Android companion) during focus sessions (**Focus Mode**) and until the daily goal is met (**Daily Accountability Mode**).

## 2. Scope

**In:** enforcement settings, web strategy (blocklist/allowlist), web allowlist with presets, per-target flags on distraction targets, Android app rules with presets and system-critical protection, server-computed enforcement state, extension blocking via `declarativeNetRequest`, blocked page, Android AccessibilityService blocking + block screen, NotificationListenerService suppression, temporary and emergency unlock, acknowledgments and lockdown warnings, intercept recording.
**Out:** desktop app blocking, iOS, VPN/DNS-level blocking, blocking in incognito/private windows unless the user allows the extension there (documented in UI).

## 3. User Flows

1. **Setup (web `/settings/blocking`):** toggles Focus Mode, Daily Accountability (disabled with explanation if no DAILY goal); web strategy radio (Block my distraction list / Allow only my allowlist); distraction list with per-item switches "Block during focus" and "Block until daily goal"; allowlist with presets (Google, ChatGPT, Notion, …); extension install status per browser; Android section linking to pairing and showing paired device status.
2. **Android setup (phone, after pairing):** prominent disclosure → enable Accessibility service → enable Notification access → POST_NOTIFICATIONS → allowlist screen with two columns of checkboxes ("During focus" / "Before daily goal") over launchable apps; presets apply suggested apps; system-critical apps shown locked as always allowed.
3. **Session start with enforcement:** server computes state → pushes `enforcement:state` (socket + FCM data message to Android) → clients apply and ack → host shows "Website blocking active ✓ · Phone lockdown active ✓"; missing ack after 10 s → warning + manual lockdown QR.
4. **Blocked attempt:** extension redirects to `blocked.html` ("youtube.com is blocked during your focus session — 14:32 left", buttons: Back to focus, Request emergency unlock); Android shows full-screen `BlockActivity` with the same info and "Go home".
5. **Pause → temporary unlock:** session page or phone block screen offers "Unlock for 5/10/15 min" while paused/break.
6. **Emergency unlock:** dialog asks to type the confirmation phrase (localized, e.g. "I choose to break my focus") → 5 min unlock everywhere.
7. **Daily goal reached:** daily lock lifts on all devices; Android shows a "Daily goal achieved — apps unlocked" notification.

## 4. Functional Requirements

| ID        | Requirement                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FR-ENF-01 | `EnforcementStateSchema`: `{ version, computedAt, validUntil, focusLock: { active, sessionId?, endsAtEstimate? }, dailyLock: { active, progressMinutes, targetMinutes }, unlock: { kind, endsAt }?, web: { mode: OFF \| BLOCKLIST \| ALLOWLIST, blockedDomains: string[], allowedDomains: string[] }, android: { active, allowedPackages: string[], suppressNotifications } }`. Computed by a pure function `computeEnforcementState(input, now)` in `packages/shared/src/domain/enforcement.ts`. |
| FR-ENF-02 | The server recomputes and pushes state (incrementing `version`) on: session start/end/phase change/pause/resume, goal progress change, settings/rule change, unlock start/end, local midnight, and every 5 min while a focus lock is active (BR-ENF-09).                                                                                                                                                                                                                                          |
| FR-ENF-03 | Delivery: Socket.IO `enforcement:state` to `user:{id}` plus FCM data message `ENFORCEMENT_SYNC` (no payload except `version`) to Android devices; on receipt Android fetches `GET /enforcement/state`.                                                                                                                                                                                                                                                                                            |
| FR-ENF-04 | Clients persist the last state and apply it offline until `validUntil`; expired ⇒ unlocked (fail-open for availability, BR-ENF-09).                                                                                                                                                                                                                                                                                                                                                               |
| FR-ENF-05 | Extension applies state as dynamic DNR rules: BLOCKLIST → one redirect rule per ≤ 100 domains using `requestDomains`; ALLOWLIST → low-priority redirect-all `main_frame` rule + higher-priority `allow` rule for allowed domains; always-allowed: `WEB_APP_URL` host, API host, browser-internal schemes. Redirect target: extension page `blocked.html?d=<domain>`.                                                                                                                              |
| FR-ENF-06 | Android `AccessibilityService` observes `TYPE_WINDOW_STATE_CHANGED`; if the foreground package is not in `allowedPackages ∪ systemCritical` while `android.active`, it launches `BlockActivity` (and performs GLOBAL_ACTION_HOME).                                                                                                                                                                                                                                                                |
| FR-ENF-07 | Android `NotificationListenerService` cancels posted notifications from non-allowed packages under focus lock (BR-ENF-11) and counts them; a summary "N notifications held back" is shown when the session ends (count only).                                                                                                                                                                                                                                                                     |
| FR-ENF-08 | Intercepts: extension and Android batch-post `POST /enforcement/intercepts` with `{ events: [{ id, occurredAt, platform, target }] }` deduped per BR-ENF-12; stored as `DistractionEvent(kind = INTERCEPT, source = BLOCKED_SITE                                                                                                                                                                                                                                                                  | BLOCKED_APP)`. |
| FR-ENF-09 | Acks: clients emit `enforcement:ack { deviceId, version, applied, error? }`; the server stores the latest ack per device in Redis and emits `enforcement:device-status` to the host.                                                                                                                                                                                                                                                                                                              |
| FR-ENF-10 | Temporary and emergency unlock per BR-ENF-07/08, persisted as `EnforcementOverride`; the confirmation phrase is validated server-side against the user's locale phrase (case-insensitive, trimmed).                                                                                                                                                                                                                                                                                               |
| FR-ENF-11 | Presets for `ALLOWLIST_SITES`, `DISTRACTION_SITES`, `DISTRACTING_APPS`, `ANDROID_ALLOWED_APPS`, `ANDROID_SYSTEM_CRITICAL` are admin-managed (admin.md); applying a preset copies items.                                                                                                                                                                                                                                                                                                           |
| FR-ENF-12 | Limits: web allowlist ≤ 200 domains; Android app rules ≤ 300.                                                                                                                                                                                                                                                                                                                                                                                                                                     |

## 5. Data

`EnforcementSettings`, `WebAllowlistEntry`, `AndroidAppRule`, `EnforcementOverride`, `DistractionTarget` (flags), `Preset`, `Device`, `DistractionEvent(INTERCEPT)` — [domain-model.md §7](../business/domain-model.md#7-devices--enforcement-phase-2).

## 6. API

| Method & path                                               | Request                                                                                                | Response              | Errors                                                    |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | --------------------- | --------------------------------------------------------- |
| `GET /enforcement/settings`                                 | —                                                                                                      | `EnforcementSettings` | —                                                         |
| `PATCH /enforcement/settings`                               | `UpdateEnforcementSettingsSchema`                                                                      | `EnforcementSettings` | `ENFORCEMENT_DAILY_GOAL_REQUIRED`                         |
| `GET /enforcement/state`                                    | —                                                                                                      | `EnforcementState`    | —                                                         |
| `GET /web-allowlist` / `POST` / `DELETE /web-allowlist/:id` | `{ domain }`                                                                                           | entries               | `ALLOWLIST_ENTRY_EXISTS`, `ALLOWLIST_LIMIT`               |
| `POST /web-allowlist/from-preset`                           | `{ presetId }`                                                                                         | entries               | `PRESET_NOT_FOUND`                                        |
| `GET /android-app-rules` / `PUT /android-app-rules`         | `ReplaceAndroidAppRulesSchema` (full list)                                                             | rules                 | `ANDROID_RULE_LIMIT`                                      |
| `POST /enforcement/temporary-unlock`                        | `{ minutes: 1..15 }`                                                                                   | `EnforcementState`    | `ENFORCEMENT_UNLOCK_NOT_ALLOWED`                          |
| `POST /enforcement/emergency-unlock`                        | `{ phrase }`                                                                                           | `EnforcementState`    | `ENFORCEMENT_PHRASE_MISMATCH`, `ENFORCEMENT_UNLOCK_LIMIT` |
| `POST /enforcement/intercepts`                              | `RecordInterceptsSchema`                                                                               | `{ accepted }`        | —                                                         |
| `POST /enforcement/ack`                                     | `{ deviceId, version, applied, error? }` (REST fallback for `enforcement:ack` when the socket is down) | `204`                 | `DEVICE_NOT_FOUND`                                        |

## 7. Realtime Events

| Event                       | Direction              | Payload                                  |
| --------------------------- | ---------------------- | ---------------------------------------- |
| `enforcement:state`         | S → user's clients     | `EnforcementState`                       |
| `enforcement:ack`           | Extension/Android → S  | `{ deviceId, version, applied, error? }` |
| `enforcement:device-status` | S → user's web clients | `{ deviceId, version, applied, at }`     |

## 8. UI

Web: `/settings/blocking`, session page enforcement chips + warnings + unlock buttons. Extension: popup status, options page shortcut to web settings, `blocked.html`. Android: setup wizard, allowlist screen, status screen, `BlockActivity`.

## 9. Platform Notes

- **Firefox:** host permissions are opt-in; the extension options page and onboarding must request `<all_urls>` and show status. MV3 background is an event page (WXT handles).
- **Chrome Web Store / Google Play policies:** extension must declare single purpose; Android must show a prominent disclosure before enabling the AccessibilityService and declare its use in Play Console. Copy is in i18n files.

## 10. Acceptance Criteria

| ID        | Criterion                                                                                                                                            |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-ENF-01 | `computeEnforcementState` unit tests cover every BR-ENF-01…09 rule including union/intersection cases.                                               |
| AC-ENF-02 | Starting a session with Focus Mode (BLOCKLIST with `youtube.com`) blocks `m.youtube.com` in the extension within 3 s; `google.com` loads.            |
| AC-ENF-03 | ALLOWLIST mode blocks `reddit.com` but allows `notion.so` and the Fokuslah! app.                                                                     |
| AC-ENF-04 | Ending the session removes all extension rules within 3 s.                                                                                           |
| AC-ENF-05 | Daily lock: with DAILY goal 60 min and 30 min progress, blocked domains with `blockUntilDailyGoal` stay blocked; after reaching 60 min they unblock. |
| AC-ENF-06 | Temporary unlock is rejected while the session is running in a focus phase.                                                                          |
| AC-ENF-07 | 4th emergency unlock on the same local day returns 429 `ENFORCEMENT_UNLOCK_LIMIT`; unlocks set `hadOverride`.                                        |
| AC-ENF-08 | A state whose `validUntil` passed while offline is not enforced.                                                                                     |
| AC-ENF-09 | Android: opening a non-allowed app under focus lock shows `BlockActivity`; the dialer always opens.                                                  |
| AC-ENF-10 | Android ack missing for 10 s produces `LOCKDOWN_FAILED` and the host warning.                                                                        |

## 11. Test Requirements

Unit (shared): AC-ENF-01. API e2e: settings validation, unlock rules, intercept dedupe. Extension: Vitest for DNR rule builder (pure); Playwright with the built Chromium extension for AC-ENF-02…04. Android: unit tests for allowed-set resolution; AndroidTest (instrumented) for BlockActivity and accessibility handling on an emulator.
