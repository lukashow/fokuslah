# Feature: Admin Management

| Phase                                                                                                                    | Domain keys                                             | Depends on | Rules                                        |
| ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------- | ---------- | -------------------------------------------- |
| P1 (media, distraction and web allowlist presets), P1 (Android presets, behind `FEATURE_ENFORCEMENT`), P4 (achievements) | `presets`, `ambience`, `achievements` (admin endpoints) | auth       | [permissions.md](../business/permissions.md) |

## 1. Purpose

Let seeded admins curate global catalogs used by all users: distraction/allowlist presets, Android app presets, built-in media, and the achievement catalog. Admins have **no access** to other users' data.

## 2. Scope

**In:** CRUD presets, reorder, activate/deactivate; edit media asset metadata (title, license, attribution, active, order) and add YouTube background presets; deactivate achievements; audit logging of all admin writes.
**Out:** user management, impersonation, analytics across users, uploading media files (static files are added via code changes in `apps/web/public/media/` plus a seed entry).

## 3. Requirements

| ID        | Requirement                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FR-ADM-01 | All endpoints under `/admin/*` require `role = ADMIN` (`@Roles('ADMIN')`); others get `403 FORBIDDEN`.                                                                                                                                                                                                                                                                                                                                                                                                                      |
| FR-ADM-02 | Presets: `key` unique slug (`^[a-z0-9-]{3,50}$`), `items` validated per kind (domains normalized; package names `^[a-zA-Z][\w]*(\.[a-zA-Z][\w]*)+$`; app names 1–60 chars), max 500 items.                                                                                                                                                                                                                                                                                                                                  |
| FR-ADM-03 | Deactivating a preset hides it from users; users' copied items remain (copies are independent). Deleting a preset is allowed only if inactive; user rows keep `presetId` set to null.                                                                                                                                                                                                                                                                                                                                       |
| FR-ADM-04 | Media assets: `STATIC` assets must reference a path starting with `/media/` that exists in the web build manifest (validated against a generated list `apps/web/public/media/manifest.json`); `YOUTUBE` assets store a validated id (BR-TLS-06).                                                                                                                                                                                                                                                                            |
| FR-ADM-05 | Achievement catalog rows come from code (seed); admin can only toggle `isActive`. Deactivated achievements are not evaluated or shown as locked; previously unlocked ones stay visible.                                                                                                                                                                                                                                                                                                                                     |
| FR-ADM-06 | Every admin write creates an `AuditLog` (`ADMIN_PRESET_*`, `ADMIN_MEDIA_*`, `ADMIN_ACHIEVEMENT_*`) with before/after diff of non-sensitive fields.                                                                                                                                                                                                                                                                                                                                                                          |
| FR-ADM-07 | Seed data (`packages/db/src/seeds/`) provides initial presets: distraction sites by category (social media, video streaming, gaming, news, shopping), allowlist presets (`google-workspace`, `chatgpt`, `notion`, `learning` …), distracting apps, Android allowed app suggestions, Android system-critical packages (e.g. `com.android.settings`, `com.android.systemui`, `com.google.android.dialer`, `com.android.phone`, `com.google.android.apps.messaging`, `com.android.emergency`). Seeding is idempotent by `key`. |

## 4. API

| Method & path                                                | Request                  | Response                                                                                        |
| ------------------------------------------------------------ | ------------------------ | ----------------------------------------------------------------------------------------------- |
| `GET /admin/presets`                                         | `kind?`                  | `Preset[]` (incl. inactive)                                                                     |
| `POST /admin/presets`                                        | `CreatePresetSchema`     | `201 Preset`                                                                                    |
| `PATCH /admin/presets/:id`                                   | `UpdatePresetSchema`     | `Preset`                                                                                        |
| `DELETE /admin/presets/:id`                                  | —                        | `204` (`PRESET_ACTIVE` if active)                                                               |
| `GET /admin/media-assets`                                    | —                        | `MediaAsset[]`                                                                                  |
| `POST /admin/media-assets`                                   | `CreateMediaAssetSchema` | `201 MediaAsset`                                                                                |
| `PATCH /admin/media-assets/:id`                              | `UpdateMediaAssetSchema` | `MediaAsset`                                                                                    |
| `GET /admin/achievements` / `PATCH /admin/achievements/:key` | `{ isActive }`           | `Achievement`                                                                                   |
| `GET /admin/system/queues`                                   | —                        | BullMQ counts per queue/state                                                                   |
| `GET /admin/system/metrics`                                  | `from`, `to`             | Aggregate product KPIs only (DAFH, session completion rate, active users) — never per-user rows |

## 5. UI

`/admin` area (route group `(admin)`), visible only to admins: Presets (tabs by kind, editor with item list textarea + validation feedback), Media, Achievements (P4). Uses the same component system; no separate admin app.

## 6. Acceptance Criteria

| ID        | Criterion                                                                       |
| --------- | ------------------------------------------------------------------------------- |
| AC-ADM-01 | A USER calling any `/admin/*` endpoint receives 403.                            |
| AC-ADM-02 | An admin calling `GET /focus-sessions/:id` for another user's session gets 404. |
| AC-ADM-03 | Creating a preset with `https://YouTube.com/` stores `youtube.com`.             |
| AC-ADM-04 | Each admin write produces exactly one audit log row.                            |
| AC-ADM-05 | Running the seed twice produces no duplicates.                                  |
