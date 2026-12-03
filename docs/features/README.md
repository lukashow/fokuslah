# Feature Specifications — Index

> **Authority:** Feature specs define **what** each feature does (requirements, API surface, UI, acceptance criteria). Business rules they rely on live in [`docs/business/feature-rules.md`](../business/feature-rules.md) and are referenced by ID, never restated.
>
> Product source: [`docs/product/scope.md`](../product/scope.md) and [`docs/product/user-journeys.md`](../product/user-journeys.md).

## 1. Feature Map

The **domain key** is the canonical kebab-case name used for code folders across the monorepo:

- API module: `apps/api/src/modules/<key>/`
- Zod schemas: `packages/schemas/src/<key>/`
- Web feature: `apps/web/features/<key>/`
- Android package (P5): `com.stuckqueuevalley.fokuslah.ui.<key without hyphens>`

| Spec                                                 | Phase                                             | Domain keys                                | Summary                                                                                                                                  |
| ---------------------------------------------------- | ------------------------------------------------- | ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| [auth.md](./auth.md)                                 | P1                                                | `auth`                                     | Email/password registration, verification, login, token refresh, password reset, auth sessions.                                          |
| [users.md](./users.md)                               | P1                                                | `users`                                    | Profile, preferences, goals, onboarding, consent, deletion, export.                                                                      |
| [focus-sessions.md](./focus-sessions.md)             | P1                                                | `focus-sessions`                           | Pomodoro session lifecycle, timer, host, summaries.                                                                                      |
| [attention-monitoring.md](./attention-monitoring.md) | P1 (webcam face/gaze + Android camera)            | `attention-monitoring`                     | Webcam face/gaze and the Android camera companion, calibration, violations and alerts; P2 desktop-host pickup confirmation.              |
| [screen-monitoring.md](./screen-monitoring.md)       | P1                                                | `screen-monitoring`                        | Extension-bound and browser-only visual checks, Privacy Pause, verdict-only Focus Timeline, distraction targets, domain signals and separately consented request-only enrichment.                       |
| [analytics.md](./analytics.md)                       | P1                                                | `analytics`                                | Session summaries, goal progress, trends, hours, distraction breakdown, insights.                                                        |
| [productivity-tools.md](./productivity-tools.md)     | P1                                                | `tasks`, `habits`, `hydration`, `ambience` | To-do list (incl. session task panel data), habit schedules/targets/heatmap, in-session due habits, hydration logs, music & backgrounds. |
| [calendar.md](./calendar.md)                         | P1 base; P3 import and markers                    | `calendar`                                 | Baseline P1 calendar; P3 adds a gated `.ics` timetable preview/import and non-busy stage-target markers.                                 |
| [notifications.md](./notifications.md)               | P1                                                | `notifications`                            | In-app center, Web Push, FCM, email delivery.                                                                                            |
| [device-pairing.md](./device-pairing.md)             | P1 (Companion Offers, registration) / P2 (pickup) | `devices`                                  | Companion Offers, device registration, lockdown codes, device registry; P2 desktop-session pickup binding.                               |
| [enforcement.md](./enforcement.md)                   | P1 (browser + Android behind flag)                | `enforcement`, `presets`                   | Web blocking and optional nudges; Android app profiles, notification holding and unlocks.                                                |
| [planner.md](./planner.md)                           | P3                                                | `planner` (+ `ai`)                         | Encrypted documents and server OCR, reviewable AI subtask breakdown and stages, deterministic stage-aware scheduling and rebalance on the task hierarchy. |
| [social.md](./social.md)                             | P4                                                | `rooms`, `leaderboards`, `achievements`    | Study rooms with video, leaderboards, achievements, streaks.                                                                             |
| [android-app.md](./android-app.md)                   | P1 companion + P2 extras / P5 full                | — (Android app)                            | Hand camera and enforcement companion, P2 profiles/widget/usage/pickup extras, P5 native parity.                                         |
| [admin.md](./admin.md)                               | P1+                                               | `presets`, `ambience` (admin endpoints)    | Admin management of presets, media catalog, achievements.                                                                                |

Removed specs: `projects.md` and `teams.md` (not part of the product scope; see glossary §8); `ai.md` (replaced by `planner.md` + `calendar.md`).

## 2. Platform Coverage

| Feature              | Web (Next.js/PWA)                | Extension           | Android companion (P1 + P2 extras)                       | Android full (P5)          |
| -------------------- | -------------------------------- | ------------------- | -------------------------------------------------------- | -------------------------- |
| Auth                 | ✅                               | Login only          | Login only                                               | ✅ full                    |
| Users / onboarding   | ✅                               | —                   | —                                                        | ✅                         |
| Focus sessions       | ✅ host                          | Observe; open Focus | Observe                                                  | ✅ host                    |
| Attention monitoring | ✅ webcam (face, gaze)           | —                   | ✅ hand camera companion; P2 pickup input (privacy gate) | ✅ front camera (optional) |
| Screen monitoring    | ✅                               | Tab signals (P1)    | —                                                        | ❌ (scope limitation)      |
| Analytics            | ✅                               | —                   | Local usage charts only (P2, privacy gate)               | ✅                         |
| Productivity tools   | ✅                               | —                   | —                                                        | ✅                         |
| Calendar             | ✅                               | —                   | —                                                        | ✅ (day/week)              |
| Notifications        | ✅                               | Badge only          | Push                                                     | ✅                         |
| Pairing              | ✅ Companion Offers, lockdown QR | —                   | ✅ accepts offers, scans QR; P2 pickup binding           | ✅                         |
| Enforcement          | Settings UI                      | ✅ web blocking     | ✅ app/notification blocking; P2 profiles                | ✅                         |
| AI planner           | ✅                               | —                   | —                                                        | ✅ (no uploads)            |
| Social               | ✅                               | —                   | —                                                        | ✅                         |

## 3. Spec Template (all feature specs follow it)

```markdown
# Feature: <Name>

| Phase | Domain keys | Depends on | Rules |

## 1. Purpose

## 2. Scope (In / Out)

## 3. User Flows

## 4. Functional Requirements (FR-<CODE>-NN)

## 5. Data (entities touched; link to domain-model.md)

## 6. API (method, path, auth, request schema, response schema, errors)

## 7. Realtime Events (if any)

## 8. UI (routes, screens, required states)

## 9. Platform Notes (extension / Android)

## 10. Acceptance Criteria (AC-<CODE>-NN, each independently testable)

## 11. Test Requirements
```

Feature codes: `AUTH`, `USR`, `SES`, `ATT`, `SCR`, `ANL`, `TLS`, `CAL`, `NTF`, `DEV`, `ENF`, `PLN`, `SOC`, `AND`, `ADM`.

## 4. Conventions Used in Specs

- API paths are relative to `/api/v1`. All endpoints require authentication unless marked **Public**.
- "Schema" names refer to Zod schemas exported from `@fokuslah/schemas` (e.g. `CreateTaskSchema`). Request/response DTOs are generated from them (see [`docs/standards/openapi.md`](../standards/openapi.md)).
- Error codes are from `packages/shared/src/constants/error-codes.ts` (see [`docs/architecture/api.md`](../architecture/api.md) §4).
- Web routes are shown without the `/[locale]` prefix; every route is actually `/{locale}/...`.
- "List" endpoints use the standard pagination contract unless stated otherwise.
