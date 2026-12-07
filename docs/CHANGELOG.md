# Changelog — Fokuslah!

All notable changes to this project are documented in this file.

The format follows [Keep a Changelog 1.1.0](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/). Phase releases map to major versions (Phase 1 → `1.0.0`, Phase 2 → `2.0.0`, …); see [ROADMAP.md](./ROADMAP.md).

## How to Update (agents and contributors)

- Add entries under `## [Unreleased]` in the same change that introduces them, in the matching group: `Added`, `Changed`, `Deprecated`, `Removed`, `Fixed`, `Security`.
- One line per user-visible or developer-relevant change, written for humans, prefixed with the scope in bold, e.g. `- **api:** Add focus session pause/resume commands (M2-02).`
- Do not log internal refactors without behavior change, formatting, or test-only changes.
- Breaking API changes go under `Changed` or `Removed` and start with `**BREAKING**`.
- Only humans cut releases: they rename `Unreleased` to the version with a date and tag it.

## [Unreleased]

### Added

- **ambience:** Add 15 original, self-hosted instrumental study tracks in piano, chill, and ambient styles (FR-TLS-16).

- **web:** Skip the preparation countdown when ready, shuffle first-party Focus backgrounds, and pick website presets and phone-blocking timing during onboarding (CR-0052).

- **android:** Add on-device blocklist **Presets** (Games, Social Media, Video & Entertainment, Messaging, Shopping) using a hybrid curated package map plus Android native `ApplicationInfo.category` / `FLAG_IS_GAME` classification, with one-tap immediate Enable/Disable per category, per-category app detail pages, a Presets button under the Blocked Apps search bar, and a Blocked Apps shortcut above Phone Blocking Policy in Settings (M8-03).
- **web:** Add a self-hosted animated cozy-fireplace scene with the procedural fire, embers, snowfall and live clock, selectable by every user from both settings and the active-session background drawer. Existing installations receive the new stock backgrounds through a migration.
- **web:** Add eight self-hosted stock scene backgrounds (rose leaf, George Peabody Library, Mühlviertel, sunrise pier, desk, blue ice cave, library shelves, hilltop castle), compressed to WebP.
- **web, api:** The task page can now plan an assignment from 1–3 uploaded PDF/image files plus optional 250-character context. AI proposes tasks with due dates, estimates, priorities and a short rationale; the user selects which tasks to add.
- **web, api:** Fixed commitments can now be extracted from up to 3 PDF/JPG/JPEG/PNG documents (1 MB each) with an AI review dialog; users tick the suggested commitments they want and add them as normal fixed blocks. Each user gets 3 extractions per local day.
- **auth/web:** Add 8-character single-use browser extension login code (`POST /api/v1/auth/extension-login-token`, 5-minute TTL, SHA-256 hashed in Redis, accepted case-insensitively on `POST /api/v1/auth/login` with atomic single-use consume) and a **Browser extension login code** card on **Settings → Devices** plus a link from the Focus Extension Install dialog, allowing Google/GitHub/Firebase users to sign into the unchanged browser extension (CR-0039).
- **android:** Bundle the self-hosted Plus Jakarta Sans variable font (`res/font/plus_jakarta_sans.ttf`, SIL OFL 1.1) and apply it across `FokuslahTypography` to match the Web app's typography without external font requests (M8-04).
- **ci/android:** Update `.github/workflows/release.yml` to build, verify (`apksigner` + `aapt2` Standard permission hygiene), and publish signed `fokuslah-standard-vX.Y.Z.apk` and `fokuslah-full-vX.Y.Z.apk` assets (with `SHA256SUMS.txt`) directly to GitHub Releases on `v*` tags and as workflow artifacts on manual `workflow_dispatch`, fixing signing environment variable names to match `apps/android/app/build.gradle.kts` (M8-04).
- **android:** Add automatic silent refresh on foreground resume and tab switches plus native pull-to-refresh (`PullToRefreshBox`) on Home, Tasks, and Stats, and apply the Fokuslah Bento design system across all remaining secondary screens (`Devices`, `CameraCompanion`, `CompanionOfferSheet`, `Permissions`, `Allowlist`, `LockdownScan`, and `EndpointSettings`) (M8-04).
- **android:** Wire live Web productivity data into all four Android tabs — Bento Home dashboard (personalized greeting, live active focus session progress, daily goal ring, focus/productivity KPIs, 1-tap `+250 ml` hydration), interactive Tasks/Habits/Hydration tab (create/complete tasks, daily habit check-ins with streaks, water intake tracker), Stats tab (7d/30d KPI grid, custom Compose daily trend bar chart, recent session history), and Settings user profile card (M8-04).
- **web:** Settings → Account consolidates private profile details, sign-in methods and Privacy & Data. Optional pronouns are editable, and old privacy settings links still work (CR-0034).
- **web:** Settings → Preferences → Sign-in methods lets owners prove their original sign-in and connect another method to the same account. Legacy passwords are preserved, including for admins. Linking stays off by default (CR-0033, ADR 0034).
- **auth/web/android:** Add one-time PKCE (`S256`) browser sign-in handoff (`POST /api/v1/auth/handoff/issue`, `POST /api/v1/auth/handoff/exchange`, `/[locale]/android-handoff`, and `fokuslah://auth-callback` deep link) so Android users can sign in with Firebase Email/Password, Google, GitHub, or legacy accounts via the web app while preserving Firebase refresh-token revocation checks on Android sessions.
- **web:** Focus sessions now play first-party start, last-five-second tick, rest-finish and lose-focus sound effects; the lose-focus reminder follows the SOUND alert preference and notification volume.
- **web:** Starting a focus session now opens the active screen with a full-screen 10-second “Get ready” overlay; the timer stays paused until it ends, it can be extended by one minute up to three times only in the final 30 seconds of the current window, and Quit ends the session.
- **db:** `pnpm db:seed-demo <email> <password> <display-name>` creates a local demo account with about a month of realistic activity, optional `--reset` and `--complete-onboarding`.
- **web:** New habits now start from a builder dialog — plan with AI from an intended target, or fill the form manually. AI plans appear as editable, removable drafts saved in one go, and habits gained a description field (FR-TLS-11).
- **api:** `POST /habits/plan` turns a goal into a small validated habit plan for the habit builder.
- **web:** The first-run flow is now a focused six-step canvas: welcome and focus aims, gamified daily goal with live rank, Mad-Libs schedule with multi-select time windows and an on-device Q&A fallback, Android/browser companions with a live device count, consent review, and a launch screen with optional per-tab tours (FR-USR-07, AC-USR-11).
- **web:** Settings → Preferences offers **Reset onboarding**, with a confirmation dialog, to restart the guided setup at step 1 without deleting goals, consents, calendar or paired devices (FR-USR-13).

### Changed

- **web:** Match onboarding blocking controls to the app theme and show website names with bundled icons while keeping the domain-based rules (CR-0052).

- **web, api:** Apply browser blocking automatically with an eligible extension; preselect ready face tracking in Focus without starting capture (CR-0051).

- **web:** Use direct extension listings and the existing access-token controls in onboarding, simplify the marketing footer, update the displayed Terms date, and highlight the Focus Start session action.

- **web, api:** Turn browser Focus Mode on by default for accounts without saved blocking settings. Preserve existing choices and leave Daily Accountability and Android settings unchanged (CR-0048).
- **web, api:** Add optional task details and use them in task and focus-session AI suggestions, with a Generating… state and high reasoning on supported text models (CR-0049).
- **web:** Add install actions, QR-only Standard and Extended Android downloads in Devices and onboarding (with an Extended-only code in focus-session blocking setup), and icon-only installed or registered states in Device integration.
- **auth:** Web and Extension can use one shared permanent sign-in token. Only explicit regeneration from Account Settings replaces it. Web signup uses Google and GitHub. The legacy password-registration endpoint no longer creates accounts; existing password access is retained during transition. (CR-0046)
- **web:** Show only Google and GitHub in Account sign-in methods and add a Web sign-in token guide alongside the extension guide (CR-0046).
- **android:** Simplify each Blocked Apps row to app icon + name + single checkbox (persisting both `blockDuringFocus` and `blockBeforeDailyGoal` so blocking timing is controlled solely by Settings → Phone Blocking Policy), and move the inactive Accessibility permission reminder to the top of Home directly below the username in high-contrast red (`#EF4444`) (M8-03, M8-04).
- **android:** Raise `compileSdk` and `targetSdk` from API 35 to API 36 (Android 16) to meet Google Play target API level requirements (M8-04).
- Web mailbox confirmation can resume sign-in in the initiating browser when the default-off continuation flag is enabled. (CR-0041)

- With email-only Web sign-in enabled, login asks for an email instead of a password; registration still asks for both and uses a shared inbox screen for new and existing addresses. (CR-0042)

- **web/auth:** Email-first Login offers email links, Google and GitHub without a password switch. Register retains its password field. Hosted first-password setup remains off (CR-0044).

- **android:** Restrict custom server endpoint switching to Debug builds only (`ENABLE_CUSTOM_ENDPOINTS = false` in Release), move Phone Blocking Policy controls (with persistent offline-safe DataStore defaults: focus lock ON, daily goal lock OFF, notification snooze ON for blocked apps only, plus immediate offline disable + reconnect auto-sync), Manual Lockdown QR, and Devices exclusively into Settings while adding a clickable Settings policy hint on Home's lock status card, place the Temporary Unlock notice and errors directly below the 5/10/15 min buttons, add navigation bar inset padding to the Blocked Apps save button, and add a "Manage in system settings" shortcut to enabled rows on the Permissions screen (M8-03, M8-04).
- **BREAKING** **android, api, web, db:** Switch Android app blocking from allowlist (`allowedPackages`, `allowDuringFocus` / `allowBeforeDailyGoal`) to blocklist mode (`blockedPackages`, `blockDuringFocus` / `blockBeforeDailyGoal`, excluding system-critical packages), add Drizzle migration `0025` and user-selectable `notificationSuppressionMode` (`BLOCKED_APPS` vs `ALL_NON_EXEMPT`) across Android Home/Settings and Web Blocking Settings (EN/MS/ZH), and exempt system clock apps plus urgent full-screen/insistent alarm notifications (M8-03).
- **screen monitoring:** Eligible screen checks now run every 30 s by default and active sessions cap the interval at 30 s; a single IRRELEVANT result at confidence 0.8 or above confirms immediately instead of waiting for a second check.
- **web:** Monitoring corner dots are static, without the ping animation.
- **web:** Active-session monitoring HUD controls now use a green/red corner dot instead of status pills, and the screen drawer shows a tick/cross state, the last seven checks as colored dots with hover details, the daily quota as “x of y checks used today”, and a live “last checked … seconds ago (next … seconds)” countdown.
- **web:** Webcam calibration now waits 5 s before the first point, settles 0.5 s between points, records head bounds only (the gaze part is skipped), and can be exited back to the previous state or the focus setup page.
- **web:** Face tracking can now be recalibrated from its proctoring card, and the extension/phone cards gain small in-card refresh/reconnect actions.
- **web:** Viewing an active session from another device or tab now opens a full-screen “running elsewhere” dialog with switch-to-this-device and end-session actions instead of a small banner.
- **web:** A focus setup now drops selected task IDs that are no longer in TODO (for example after completing them), keeping the selected count and the started session payload consistent.
- **web:** Serve focus-session sounds from the static `/sounds` path and keep the YouTube ambience volume enabled unless a separate music track is actually playing.
- **web:** The active focus HUD now keeps only one drawer open at a time; the due-habits drawer uses the shared padding and shows an empty state when nothing is due, and the cycle/ETA line uses white text in dark mode.
- **web:** Focus Proctoring selected cards now use a full ink/white inversion and the panel shows the selected method count as n/5.
- **web:** Retire the separate legacy sign-in option when Web broker sign-in is enabled. Flag-off Web fallback and existing client APIs are unchanged (CR-0037).

- **web, api:** Account adds a private manual status and profile picture, preserves stored pronouns without displaying the editor, and opens sign-in linking directly for the selected method. Recent verified legacy proof can be reused for the same live Web session (CR-0035).
- **web:** Account puts the photo edit pencil on the avatar, shows colored private status markers in the picker and on the avatar, and returns to Account automatically after a successful direct connection. Re-authentication still appears when fresh proof is needed (CR-0035).
- **web:** Simplified the Account status picker to No status, Online, and Offline. The helper copy was removed; previously saved custom statuses remain stored (CR-0035).
- **web:** Integrate the six-step onboarding flow with verified signup, preserve unedited focus schedules, and have the privacy review record camera and screen monitoring consent (CR-0032).

- **web:** Finish new Firebase Web signup with display name and Terms after identity verification, keep the selected theme through loading, and set a new password on the branded first-party page (CR-0031).

- **web:** Sign in returning Firebase Web users from either auth page, and ask new users for a display name only after sign-in, in first-time onboarding (CR-0030).

- **web:** Show progress after Google or GitHub returns, handle verification and password-reset links on the app, and finish sign-in within five minutes when the original signup tab is still active. Release flags remain off (CR-0029).

- **web:** Make local auth previews non-interactive for account actions, keep password guidance available without a live policy lookup, and explain sign-in failures by action (CR-0027).

- **web:** Give login and registration more space, add language selection, show password rules on demand, and keep pre-redirect Terms consent on registration only (CR-0027).

- **web:** Improve sign-in form contrast and password controls, and allow Terms-confirmed social signup before redirect (CR-0027).

- **Web auth:** New password forms show a localized checklist as users type, including the configured password requirements when available (CR-0025).
- **web:** Screen monitoring setup is now a direct flow (CR-0023): tick Screen → one per-session consent dialog → "Allow and share my screen now" opens the picker.
- **web:** The dashboard "Focus sessions" third card is now **Custom**: it opens a dialog collecting the four Pomodoro numbers (focus minutes, short break, long break, planned cycles) and deep-links to the focus setup form with the custom timer prefilled (was the To-do/tasks card).

### Removed

- **screen monitoring:** The extension no longer participates in screen monitoring at all (CR-0024): extension binding, host challenge, tab signals and transient browser enrichment are removed from web, extension and API; screen checks rely on the captured image and the local sensitive-screen veto only. The extension keeps blocking, nudges, launcher and device registration.
- **screen monitoring:** Browser-only screen checks now run in the direct flow (M4-04 hold lifted, CR-0024): ticking Screen with consent opens the picker immediately and AI screen checks upload; the local sensitive-screen veto worker ships with the M4-04 calibration release.

### Fixed

- **web:** Link directly to the published extension listings from Focus setup, matching onboarding (CR-0051).
- **ambience:** Start playback from the track title in Settings; keep Play/Pause in the main player (FR-TLS-17).

- **web:** Remove the old password sign-in option and redirect old recovery pages to token login without changing the shared auth API (CR-0047).
- **web:** Keep Playwright fixtures out of production Web image typechecking without removing them from the workspace checks (CR-0046).
- **api, extension:** Serve the pre-blocklist `android` shape (`allowedPackages: []`) on HTTP and Socket.IO `enforcement:state` responses to legacy Chrome Web Store / Firefox Add-ons extensions that do not advertise schema v2 (`X-Fokuslah-Enforcement-Schema: 2` / `enforcementSchema: 2`), while keeping canonical blocklist responses for Web, Android, and updated extensions and making the extension parser tolerate future Android-only schema changes (M8-03).
- **web/auth:** Only include GitHub access proof for GitHub when verifying or adding a sign-in method in Account Settings (CR-0033).

- **android:** Guard `FokuslahNavHost` `LaunchedEffect` navigation calls until the `NavHost` graph is attached (`currentRoute != null`), eliminating the `IllegalArgumentException` cold-start crash after Force Stop + Clear Data, and harden `FokuslahApp` coroutine cleanup and `TokenStore` Tink keyset recovery (M8-04).
- **web:** Change the Mobile App Blocking card's top-right action in `FocusProctoringPanel` to refresh registered devices (`GET /devices`) instead of unconditionally opening the "install Android app" dialog when an Android device is already connected.
- The waiting Web sign-in tab now picks up a successful mailbox sign-in from another tab without a manual refresh. The confirmation tab closes after the handoff when the browser permits it, and opens the signed-in page otherwise. (CR-0041)

- **web:** The session summary now shows skeleton placeholders for the AI overview, per-task titles and screen timeline while their data loads.
- **web:** A screen share granted during focus setup no longer stops when the active session opens; transient lease denials are retried instead of tearing down the share. Resume screen sharing after a refresh re-requests the lease and restarts the capture without asking for consent again. Host loss or a component remount now only suspends checks; the lease keeps the capture track until revoke, session end or navigation away.
- **api:** Screen checks no longer fail with `AI_PROVIDER_UNAVAILABLE` when ILMU is configured with the legacy shorthand `AI_MODEL_SCREEN=ilmu`; it resolves to the reviewed `ilmu-vision-v1.3` model.
- **web:** Losing the face or moving the head out of range now needs 30 s to count as one violation; the reminder chimes every 10 s until acknowledged or recovered and can be snoozed for a minute.
- **web:** The active focus HUD gains a **Face tracking** widget with a local live preview, head readings and monitoring state, including a status pill that shows when the head leaves the calibrated range.
- **web:** Failed legacy sign-ins without an API error envelope (for example a gateway 500 or network failure) now say "Something went wrong" instead of blaming the email or password.
- **shared/api:** Decouple Android focus and daily enforcement lock computation in `computeEnforcementState` from browser `focusModeEnabled` / `dailyAccountabilityEnabled`, so Android app blocking activates whenever `androidFocusEnabled` or `androidDailyEnabled` is enabled even when browser blocking is off.
- **web:** Decouple Mobile App Blocking from Hand Detection in `FocusProctoringPanel` so selecting mobile app blocking checks registered Android devices (`GET /devices`) and persists `androidFocusEnabled` / `focusModeEnabled` on session start instead of triggering a camera Hand-Detection Companion Offer (`POST /companion-offers`).
- **android:** Default the Hand Detection Camera Companion (`CameraCompanionPipeline`) to the front camera (`DEFAULT_FRONT_CAMERA`) with rear-camera fallback.
- **api:** Pin historical Web broker accounts to their verified, unambiguous original provider at sign-in, and require a provider subject on signup (CR-0033).
- **web:** Clear proof and sign out of the provider session on a failed or cancelled link. If a Connect popup is blocked, continue in the current tab (CR-0033, CR-0035).
- **web:** Explain expired linking attempts and sign-in method conflicts when returning from Google or GitHub (CR-0035).
- **web:** Starting a session blocked by missing monitoring consent now names Settings → Monitoring instead of showing the generic error.
- **web:** Ship the self-hosted FaceLandmarker model and wasm runtime in the production image so camera calibration loads the model instead of failing with a 404; the release image build now rejects a missing or corrupt staged model.
- **web:** Analytics and the dashboard now show localized distraction source/category labels and session categories instead of raw message keys.
- **web:** The calendar legend and availability labels now resolve their localized keys instead of rendering the raw `calendar.legend.availability` key.
- **web:** Keep signup confirmation on a localized loading screen through the onboarding handoff and hide its redundant Sign in link (CR-0030).
- **web:** Show progress when an email link opens, and handle verification already completed in another tab without treating a normal handoff as an expired link (CR-0029).

- **web:** Disarm automatic sign-in if the user leaves during account creation or while the verification email is still sending, and clear stale verification state without loading the provider SDK when Web auth is off (CR-0029).

- **web:** Keep auth input locked while restoring a social redirect, preserve safe login destinations across locales, and show one public error for invalid credentials (CR-0027).
- **web:** Restore language names, retry password-policy lookup after a rejection, and preserve the dashboard summary button's contrast in dark mode (CR-0027).
- **Developer tooling:** Bind the emulator-backed Web and API to loopback and run the pinned Firebase CLI with an allowlisted environment (CR-0028).

- **Web auth:** A verified email/password sign-in that has no Fokuslah! account yet now opens the display-name + Terms step instead of failing with "Create your Fokuslah! account first"; the account is still created only by that explicit submission (CR-0025).
- **Web auth:** When an email is already associated with another sign-in method, the alert tells users to use their original method instead of asking them to retry (CR-0025, CR-0026).
- **Web auth:** Sign-in and registration show email, Google and GitHub together with Fokuslah! wording. Verified email registrations can finish from the same form; legacy password URLs still work, and the authentication provider is named only in the privacy notice (CR-0025, CR-0026).
- **Firebase Web auth:** Isolate the default-off broker from legacy login quotas, bind deletion confirmation to a live session, preserve legacy password recovery, harden the OAuth helper, and make GitHub signup retry and email recovery clearer (CR-0025, CR-0026).
- **Web auth:** When enabled, a new GitHub user whose OAuth return reaches login can enter the existing signup form without restarting authorization; matching verified primary-email proof skips redundant verification (CR-0026).
- **Screen monitoring:** New sessions honor the saved heartbeat, the live HUD exposes Privacy Pause, and an unavailable quota check has its own retry state.
- **Focus sessions:** The summary offers retry when screen timeline eligibility could not load; summary and history preserve one-decimal productivity.
- **Extension:** Options no longer offers a retired in-page reminder opt-in; existing grants can be withdrawn. Token rotation no longer marks a connected device offline.

- **Screen monitoring:** Direct shares keep the native picker gesture and survive consent refresh and session navigation. Timed-out candidates release the capture slot without ending the share.
- **Screen monitoring:** Direct checks validate the stored lease time and the session consent version. The consent dialog discloses the absence of a local sensitive-content filter, and the API rechecks authorization on every provider attempt.
- **Focus sessions:** A host can explicitly resume after Privacy Pause closes an auto-pausing screen episode. Live and late distraction events must come from the session host and match its monitoring configuration.

- **android:** Keep Protobuf Lite, Google Flogger, and TensorFlow Lite classes in R8 ProGuard rules so MediaPipe on-device hand detection initializes cleanly in minified Release builds (M8-04).
- **Focus sessions:** The in-session page lost its immersive scene UI (background, task/stats/music drawers, proctoring panel, phase ETA, skip confirmation) when the M8-04 merge resolved `focus-session-view.tsx` with the branch side. Restored, keeping the M8-04 lockdown warning banner.

### Added

- **android:** Split Android builds into `standard` and `full` Gradle product flavors from a single codebase (`standard` strips Accessibility Service, Notification Listener, boot receiver, and battery optimization permissions for friction-free GitHub APK sideloading while retaining Hand Detection Companion; `full` keeps all M8-03 App Blocking features), and introduce the Fokuslah Android Design System (Web pastel Bento palette, rounded cards/pills, Aura canvas, goal ring) with a 4-tab bottom navigation shell (`Home`, `Tasks`, `Stats`, `Settings`) (M8-04).
- **Developer tooling:** Run `pnpm dev:auth` to test local email signup, verification, and simulated Google/GitHub sign-in without staging accounts or Firebase credentials (CR-0028).
- Default-off Firebase Web sign-up and sign-in using existing Fokuslah! sessions, with provider reauthentication for deletion (CR-0025).

- **android:** Configurable API/realtime and web app endpoints in Settings and the Login screen for testing (English, Malay, Simplified Chinese), gated by `BuildConfig.ENABLE_CUSTOM_ENDPOINTS` (`FOKUSLAH_ENABLE_CUSTOM_ENDPOINTS` env/Gradle override), enforcing `https://` in Release builds and automatically signing out when switching API servers.
- **web:** Public legal pages: `/[locale]/privacy` and `/[locale]/terms`, linked from the landing footer legal bar, in English, Malay and Simplified Chinese. The privacy policy is grounded in the PRV rules and written as a PDPA (Malaysia, 2010) s.4 notice — controller identity, processing purposes, on-device guarantees, third-party disclosures (ILMU AI, FCM), cross-border transfer conditions, sensitive-data statement, retention/deletion, PDPA rights and complaint channel.

- **api:** Authenticated users get relaxed rate limits (CR-0021): read-only requests (`GET`/`HEAD`/`OPTIONS`) are no longer throttled, write requests get the doubled per-user budget (240/min), `POST /auth/refresh` allows 60/min for a live session, and the inbound Socket.IO event budgets (`companion:signal`, `extension:active-tab`, `enforcement:ack`, calibration/hand-profile) are doubled. Anonymous limits are unchanged.

- **repo:** `deploy/` gains the documented Caddy edge: a `caddy` service in `docker-compose.prod.yml` (automatic Let's Encrypt TLS, HSTS, gzip/zstd), a two-domain `Caddyfile` routing the web origin's `/api/*` and `/socket.io/*` to the API, plus the `.env.production.example` template and a deploy runbook README; the cloudflared setup remains documented as an alternative edge.
- **web/api:** Start an unbound SCREEN session with fresh, per-session consent and an authenticated browser host lease. Visual checks and uploads remain disabled in this mode until the local sensitive-screen filter is validated. (M4-04)
- **web:** Pause or resume visual checks on the session page or supported Mini window, including by focused-window shortcut, without ending the share, timer or independent extension enforcement. (M4-04)

- **Web (M4-03):** ADR 0021 accepts a same-origin, WASM-only SigLIP change detector for local evaluation. Screen relevance and confirmation remain server-side. Production staging still requires privacy, model-rights and device review.
- **docs:** Tasks get subtasks at unlimited depth with a date-only due date at every level (main deadline on the parent), completing a parent completes its subtasks, and reordering works per parent; new WP M6-07 implements it (CR-0020).
- **docs:** The Phase 3 planner is re-specified on the unified task hierarchy: a root task is the project, AI items become subtasks, and milestones become stage tasks; the separate large-task entity is removed before implementation (CR-0020).
- **repo:** Add `docker-compose-prod.yaml`: builds the API and web images from this repository, starts Postgres/Redis on an internal network, runs migrations, and publishes only web (`51245`) and API (`51246`), with a documented `.env.prod` template and README deployment guide.
- **repo:** Root build scripts: `pnpm android:build` (debug APK), `pnpm android:run` (install + launch on the connected adb device), `pnpm build:extension:chrome` / `pnpm build:extension:firefox` (MV3 packages); `pnpm build` now builds web, API, packages, both extension targets and the Android debug APK.
- **api:** Account deletion with password re-entry, session/device revocation and cancel; encrypted JSON data export (one per local day, 7-day retention); nightly retention and account-purge jobs with 200 MB encrypted storage (M6-05).

- **api, web:** Web Push and PWA install: VAPID push subscriptions, `web-push` delivery with 1 h/24 h TTLs and 410 cleanup, a service worker that handles push/click plus offline fallback, and install/notification controls on preferences (M6-04).

- **api, web:** Ambience is available: a generated built-in music/background catalog, a persistent music player with loop/shuffle/volume, session/dashboard backgrounds, and a YouTube background that stores only the video id (M6-03).

- **api, web:** Every user starts with a seeded water habit (45-minute interval, 09:00–22:00, target 10). Its check-ins write 250 ml hydration logs, the dashboard shows today's total and count, and manual logs remain available (M6-02).

- **android, ci:** Android release readiness: release signing config (env/property-based keystore), R8 minification with resource shrinking, ProGuard rules for MediaPipe/Socket.IO/Tink/Room/Firebase/WorkManager, `release.yml` workflow building a signed AAB from CI secrets, Play Store listing metadata in English/Malay/Simplified Chinese, and policy disclosure documents for camera foreground service, Accessibility Service, Notification Listener, data safety, and battery optimization (M8-04).
- **api, android, web:** Android app blocking, notification suppression, and unlock controls behind `FEATURE_ENFORCEMENT` (default off): flat P1 `android_app_rules` (`GET/PUT /android-app-rules`, migration `0008_android_enforcement.sql`), `ANDROID_LOCKDOWN` pairing codes (`POST /pairing-codes`, atomic `POST /pairing-codes/claim` with 120 s expiry, 5-code eviction, and 10/min/IP rate limit), Android enforcement state push + FCM `ENFORCEMENT_SYNC` + 10 s ack watchdog (`LOCKDOWN_FAILED`), Android `FokuslahAccessibilityService` blocking + snooze-only `FokuslahNotificationListener` + DataStore lease persistence + Room intercept batching + `BlockActivity`/`UnlockSheet`/Permissions/Allowlist/Policy toggles/CameraX+ML Kit QR scanner, and Web `LockdownWarningBanner` (client-side QR), `MOBILE_PRESENCE` tracking, and Android blocking settings in English, Malay, and Simplified Chinese (M8-03).
- **android, shared:** Native Android hand detection and camera companion runtime: pure Kotlin hand activity engine (One Euro filter, nearest-centroid tracking, 2-D similarity-transform travel/finger decomposition, held-phone confirmation, two-phase calibration, hand session check) synced with shared CR-0012 limits, bundled Apache-2.0 MediaPipe Hand Landmarker (VIDEO) and int8 CPU EfficientDet-Lite0 models, CameraX pipeline with `CameraCompanionService` (`foregroundServiceType="camera"`), server-clock-anchored `companion:signal`/`companion:calibration`/`companion:hand-profile`/`companion:check-reset` protocol, and localized hand calibration wizard + preview toggle in English, Malay, and Simplified Chinese (M8-06).
- **api, android:** Companion Offer prompt end-to-end flow: high-priority FCM data push on offer creation and closure, authenticated device and dedicated camera-companion Socket.IO clients with token rotation/refresh, heads-up background notifications and foreground bottom sheet ("Use this phone as hand detection") with live countdown and dismissal on `companion:offer-closed`, plus the `CameraCompanionScreen` shell with camera permission request and keep-screen-on in English, Malay, and Simplified Chinese (M8-05).
- **api:** Android device registration via discriminated union on `POST /devices`, device list with presence (`GET /devices`), device update (`PATCH /devices/:id`), device revocation with socket disconnect (`DELETE /devices/:id`), and FCM data-message delivery to Android devices via `firebase-admin` (M8-02).
- **api:** Device presence tracking: devices online while they have an authenticated socket; `device:presence` events on connect/disconnect; periodic `lastSeenAt` heartbeat every 5 minutes (M8-02).
- **android:** Rebuilt the Android companion foundation with Gradle source sets, Hilt/Compose/DataStore/Tink AEAD token storage, generated Kotlin SDK authentication with single-flight refresh, Login and Settings screens in English, Malay, and Simplified Chinese, AC-AND-07 duplicate-DTO verification, and Android CI build/test/lint jobs (M8-01).
- **shared:** `pnpm generate` now writes drift-checked `limits.generated.json` for Android JVM tests (M8-01).
- **web:** The landing page gained a premium motion layer (ADR 0028): scroll-triggered section reveals, staggered card and text entrances, floating background atmosphere, hover micro-interactions on buttons/cards/nav and a page-load hero transition — all GPU-composited (transform/opacity), fast (`once` reveals) and disabled under `prefers-reduced-motion`.

### Changed

- **android:** Point default Release build API/realtime URL to `https://fokuslah-api.lukas.how` and web URL to `https://fokuslah.lukas.how` (overridable via `FOKUSLAH_API_URL`, `FOKUSLAH_REALTIME_URL`, and `FOKUSLAH_WEB_APP_URL` env vars or Gradle properties) (M8-04).
- **Screen monitoring:** New web captures use a 960 px maximum edge; the API still accepts 1024 px captures from older clients. The model-free detector is available for synthetic testing only. Production remains heartbeat-only. (CR-0021)
- **Web:** Dismissing the screen picker leaves a neutral retry status. Session summaries explain individual screen verdicts in English, Malay and Simplified Chinese; an empty history shows no timeline. (CR-0021)

- **Browser companion:** Add or remove one private domain at a time in Options; changes save immediately in this browser for the signed-in account. Options distinguishes the read-only account reminder setting from local permission grants. Popup buttons wrap in English, Malay and Simplified Chinese.

- **Browser companion (M7-03):** The popup now shows connection or required-permission status and opens Focus or Blocking Settings. Use the web for session controls and daily progress; Options retains browser grants and private-site exclusions, including withdrawal after a partial permission revocation (CR-0018).
- **Screen monitoring (M4-01):** The API can select ILMU Vision for screen checks without a new dependency or client change. Production rollout still requires account-specific retention evidence, the external 30-case evaluation and accurate recipient disclosure (CR-0017).

- **Screen monitoring (M7-04, unreleased):** SCREEN uses the browser installation bound to the focus tab. A confirmed disconnect freezes the timer until an explicit Resume; sensitive or unclassified pages suspend sampling without a violation. Tab context is a separate opt-in and is omitted without independent document proof. Browser and Android enforcement remain off by default.

- **Roadmap:** M7-02 may deliver shared device registration and its browser caller first. Android registration, presence, revocation and FCM remain in M8-02; no endpoint or feature flag is released by this sequencing change (CR-0015).

- **web:** Rebuilt the web UI on the supplied design language — Plus Jakarta typography, pastel palette and 28px bento surfaces, aura backgrounds, floating pill navigation, a split auth screen, and restyled dashboard, analytics, tasks, focus, history, onboarding and preferences screens. Real data, routes and accessibility landmarks are preserved.

- **web, api:** Habit check-ins are count-based per local date; a day counts as met when it reaches the habit's target (CR-0001).

### Deprecated

- **web:** Separate hydration reminder settings and timers; use the water habit on `/habits` (CR-0001).

### Fixed

- **repo:** The production Dockerfiles build again (turbo prune syntax, runtime workspace modules, compiled web config) and the migration entry point resolves the migrations folder from `apps/api/dist`.
- **db:** `pnpm db:migrate`, `pnpm db:migrate:test` and the db integration tests now load the workspace-root `.env` when run from the repo root, so `DATABASE_URL` / `DATABASE_URL_TEST` no longer need to be shell-exported (shell settings still take precedence).
- **api, android:** The OpenAPI generator compacts integer-literal unions (e.g. `ExtendFocusSessionDto.minutes` 5/10/15) to plain integer enums, so the generated Kotlin SDK compiles and Android `:app:assembleDebug` succeeds (PROJECT_STATE issue 23).
- **Browser companion:** The toolbar popup now opens at a comfortable width rather than squeezing launcher labels into a narrow column. It still fits narrower windows without horizontal scrolling.
- **Browser extension:** If the browser temporarily fails to remove expired blocking rules offline, the extension retries on the next expiry check instead of leaving the sites blocked (AC-ENF-08).
- **Focus sessions:** A declined host claim now keeps the socket in its previous session room and does not notify companions. A disconnect during a pending claim releases the host rather than announcing it.

- **android, web, api:** Hardened real-device enforcement reliability: detect crashed/unbound `FokuslahAccessibilityService` with a localized home warning card, exempt OEM screenshot/security packages and delay `BlockActivity` launch after `GLOBAL_ACTION_HOME`, allow Android device rebind on re-login without loosening browser session guards, and fix Web `LockdownWarningBanner` JSON wire parsing with a 5 s dismissible confirmation banner when lockdown is acknowledged (M8-03).
- **android:** Pre-copy camera frame bitmap before hand detection to prevent `IllegalStateException: Can't copy a recycled bitmap` in the phone object detector — `detectHands()` closes the MpImage which recycles the underlying bitmap, so the subsequent copy for the phone detector crashed silently (M8-06).
- **android:** Allow cleartext HTTP traffic and configurable API/realtime/web URLs for debug builds, bypass Retrofit for device register/update calls, and fetch FCM token at login for device registration (M8-02, M8-05).
- **api, sdk:** Flattened integer literal `anyOf` unions in OpenAPI output to `type: "integer"` so the generated Kotlin SDK (`ExtendFocusSessionDto`) compiles cleanly (M8-01).
- **api:** Per-IP rate limits now resolve the real client behind the Next/Caddy reverse proxy (`TRUST_PROXY`, default `loopback`), so anonymous and auth budgets no longer collapse into one shared proxy bucket that returned `429` far too easily.
- **shared/api:** Focus metrics plan the remaining Pomodoro cycles and every focus extension (BR-PRD-07); auto-paused time still counts as focus while the countdown freezes (§3.1/V3); a removed current task stops attribution.
- **api:** Analytics hourly buckets keep minutes that spill past local midnight, goal progress shows the live session, past/future daily goal windows use the requested date, unmonitored hours cannot win best/worst, recomputation upserts safely under concurrency, and weekly trend points stay inside the requested range.
- **api:** `session:updated` now carries a per-recipient `isHost`, task search treats `%`/`_` literally, and reordering a filtered task list no longer collides with hidden tasks.
- **web:** The timer device advances the phase at zero and recovers hosting from `sessionStorage` after a reload without observers taking over; completing a task removes it from the session selection; the active page gains keyboard shortcuts, an offline banner and an optional abort reason.
- **web:** Tasks gain status/due filters, debounced search, pagination, a detail panel and drag reordering; analytics ranges honour the profile timezone and week start, goal rings include live time, the heatmap colours by productivity and loading states use skeletons.

### Added

- **web, api:** Habits gain time-of-day and interval schedules, daily/weekly/monthly targets, count-based check-ins with progress, a 12-month streak wall and the habits that are due during a focus session (M6-01; CR-0001).
- **web, api:** Dashboard "Today's plan" lists today's task blocks with status and start links, free focus minutes left and tasks due today; `GET /analytics/schedule` reports schedule adherence split by source with missed minutes (M5-05).
- **web:** Calendar planning UI: week/day/month views with availability, fixed, event, flexible and task-block layers, free-time summary, drag a task onto the grid, start a session from a block, and a `/calendar/setup` editor for availability and recurring commitments. The onboarding week step opens the setup, and other tabs refresh on `calendar:updated` (M5-04).
- **Browser settings:** When browser enforcement is enabled, manage focus and daily website rules, site presets, unlocks, and registered browsers in English, Malay, or Simplified Chinese. Tab context and in-page nudges have separate revocable controls; a web preference never grants browser permissions. Both enforcement flags remain off by default (M7-05).
- **extension:** Rebuilt the browser companion for Chrome and Firefox MV3. The localized popup controls focus sessions, Options separates site access from optional reminders, and the blocked page supports emergency unlock. Changes are behind the existing server flag. Domains are not reported and reminders are not shown without verified eligibility (M7-03).
- **api/extension:** Added browser registration on `POST /devices` behind the disabled browser flag. The post-login SDK helper reuses a locally stored installation ID. A live binding cannot be displaced, and retrying a removed device cannot reactivate it. Extension startup and login UI remain with M7-03 (M7-02; CR-0016).
- **api:** Added the browser enforcement policy API (M7-01): focus and daily locks, allowlist presets, audited unlocks, deduplicated blocked-site events, and versioned state with expiring acknowledgments. Browser and Android enforcement remain off by default.
- **api:** Task blocks: schedule a task on the calendar, move/resize or cancel it, see blocks that fall outside availability, get a reminder five minutes before a planned block, and have blocks marked missed after the fact. Completing a task cancels its future blocks, and a completed session started from a block marks it done (M5-03).
- **api:** Calendar planning endpoints: weekly availability, fixed and flexible blocks, one-off events, locked flexible occurrences, an aggregated calendar view, free focus time and countdowns. Changes re-place flexible time through a debounced background job and invalidate other open clients over `calendar:updated` (M5-02).
- **api:** Added the pure calendar scheduling core (M5-01): deterministic local-time and DST expansion, default availability, free focus time with per-day totals, cross-midnight availability overlap detection and flexible auto-placement. No endpoints or UI are exposed yet.
- **web:** Added the pure host attention engine (M3-02). Synthetic observations now exercise face, gaze and companion-hand violations, alerts, pause/resume requests, and the screen and tab hooks without starting a camera or sending data. Browser monitoring is not enabled by this change.
- **api:** Companion Offers: the web asks the user's signed-in Android phones to become the hand-detection camera; the first phone to accept gets a companion token, and its signals and calibration are relayed to the session host only (M3-04).
- **web:** "Use phone camera" panel on the focus setup page with a waiting countdown, ask-again and continue-without-hand-detection (M3-04).
- **api:** Added the M4-01 screen-classification infrastructure: a deterministic mock, a server-configured OpenAI adapter, structured verdicts and a default 600 successful checks per owner's local day. Failures do not consume quota. This does not enable screen capture or add a screen-check endpoint.
- **web, api:** Manage personal distraction targets and copy active presets at `/settings/distractions`. Administrators can maintain presets and media metadata at `/admin/presets` and `/admin/media`; each successful write has an audit entry. All three screens support English, Malay and Simplified Chinese (M4-02).
- **shared:** Normalize website targets offline with a pinned Public Suffix List, including IDNs and separate tenants on private hosting domains ([ADR 0027](./adr/0027-offline-registrable-domains.md)).
- **web, api:** SCREEN sessions gain a consent dialog, sharing and quota status, and a verdict-only timeline in English, Malay and Simplified Chinese. Eligible hosts can send bounded, memory-only JPEG checks to the configured server provider. The host uses a heartbeat and one fresh confirmation; two qualifying results feed the existing violation engine. SCREEN stays unavailable without a trusted browser binding (M7). No production SigLIP runtime or model assets are included (M4-03; ADR 0021 is proposed).

- **api:** Analytics endpoints for goal-period overview, zero-filled day/week trends, hour-of-day buckets, distraction breakdowns, previous-period comparison, rules-based insights and per-task time, with owner-scoped queries and BR-GOAL-03 on-track state (M2-05).
- **db:** `daily_stats` and `hourly_stats` now record monitored focus time, and are recomputed idempotently from real focus intervals when a session ends or receives late distractions (M2-05).
- **web:** Dashboard with daily/weekly/monthly goal rings, on-track badges, active-session banner, today's sessions and last-session summary, plus an analytics page with a day/week/month switcher, trend chart, 24-hour heatmap, distraction breakdown, comparison and insights in English, Malay and Simplified Chinese (M2-05).
- **sdk:** Seven `/analytics` operations and their schemas (M2-05).
- **docs:** The Phase 3 calendar will preview a local timetable file, highlight conflicts and save selected classes without duplicating them on reimport (CR-0011).
- **docs:** The Phase 3 planner will accept scanned PDFs and printed PNG/JPEG briefs using server-side OCR; only extracted text reaches the configured planning LLM (CR-0011).
- **docs:** Phase 3 projects can have ordered milestones with user-reviewed targets, non-busy calendar markers and grouped task/session lists. Rebalance prioritizes the earliest eligible deadline across projects (CR-0011).
- **docs:** Phase 2 specifies optional, on-device app suggestions and usage charts with manual setup on denial; live usage processing requires its own PRV-05 review (CR-0010).
- **docs:** Phase 2 specifies one host-accounted phone pickup per confirmed episode, including when the camera also sees it; live detection requires separate privacy and runtime clearance (CR-0010).
- **docs:** Phase 2 specifies shared Android/Web app profiles with category mappings and a default fallback (CR-0010).
- **docs:** Phase 2 specifies a user-added goal/timer/lock widget and an independent status-refresh tile; neither is required for pairing or enforcement (CR-0010).
- **api:** Full authentication: register, login, email verification, resend, rotating refresh with reuse detection and family revocation, forgot/reset password, logout, logout-all, session listing/revocation — with account-status gates, per-route rate limits and transactional emails (M1-01).
- **web:** Sign-in, registration, email verification (one-shot link), pending-verification with resend cooldown, forgot-password and reset-password pages in English, Malay and Simplified Chinese, plus a silent cookie-based session refresh and an onboarding placeholder (M1-01).
- **sdk:** Regenerated OpenAPI contract and TypeScript SDK with the eleven `/auth` operations (M1-01).
- **api:** In-app notification center: list, unread count, mark read and mark all read, with catalog dedupe, do-not-disturb deferral during focus, a 4 h push throttle and realtime delivery (M1-02).
- **api:** Five critical transactional emails (verification, password reset, password changed, deletion scheduled/cancelled) render from one catalog in English, Malay and Simplified Chinese through a retrying email queue (M1-02).
- **sdk:** Four `/notifications` operations and the typed `notification:created` realtime payload (M1-02).
- **api:** Profile, preferences, productivity goals with achievements, onboarding progression, monitoring consents and password change; realtime sockets now authenticate and `user:updated` keeps clients in sync (M1-03).
- **web:** Onboarding wizard, preference settings with instant theme and language changes, and cross-tab refresh through `user:updated` in English, Malay and Simplified Chinese (M1-03).
- **sdk:** Ten `/users/me` operations and the typed `user:updated` realtime payload (M1-03).
- **web:** Focus session flow: a setup form with the open-task picker, current task and editable BR-SES-19 defaults plus preset/custom timers; a server-timed active page with phase/cycle, pause/resume, +5/+10/+15, skip break, stop confirmation, host/observer banner and hosting resumed after a reload; a live task panel with add/remove (max 5), current-task switching, completion with the next-task prompt and quick add; a session summary with metrics, per-task time and goal progress; and focus history — all in English, Malay and Simplified Chinese (M2-04).
- **web:** The authenticated realtime socket is now shared with feature components; `session:updated`/`session:ended` invalidate focus-session and task-panel queries, and the active page navigates to the summary when the session ends (M2-04).

- **docs:** Phone-camera hand calibration can be saved under a name and reused in later sessions (CR-0012).
- **docs:** The Android app becomes the camera for hand detection: when the web asks for the phone camera, the signed-in app offers "Use this phone as hand detection" and the first phone to accept is used; hand detection runs entirely on the phone (CR-0013).
- **docs:** The Android app registers itself after sign-in; no pairing QR is needed (CR-0013).
- **repo:** Local setup now starts PostgreSQL with a separate test database, Redis and Mailpit on loopback. Pull requests check code quality, generated-file drift, commit messages, builds, database/API integration and the public web flow in Chromium (M0-08).
- **web:** Added English, Malay, and Simplified Chinese landing pages with keyboard-accessible language navigation, nonce-based CSP, local install icons and a minimal service worker. The public landing does not start an authentication or realtime connection (M0-07).
- **sdk:** Added repeatable OpenAPI and TypeScript generation, a typed client with single-flight refresh, build-time Kotlin SDK generation, and offline Android Tabler assets with a drift check (M0-06).
- **api:** Added public liveness and readiness checks, a default-deny HTTP boundary, and an offline OpenAPI builder. Removed the mock login and profile routes; real authentication is not yet available (M0-05).
- **db:** Added the P1 PostgreSQL schema and migrations, repeatable admin/catalog seeds, and live tests for session ownership and calendar constraints (M0-04).

- **docs:** Calendar & time planning spec (`features/calendar.md`), AI planner spec for large tasks (`features/planner.md`), session task selection and task panel, ADR 0019 (offline icons, no third-party client requests), and `AGENTS.md`.
- **docs:** `DEVELOPER_GUIDELINES.md` (human playbooks for driving AI agents), documentation standard, change-request and spike processes with templates.
- **repo:** OpenCode agent system in `.opencode/` (skills, `/fk-*` commands, reviewer/auditor/docs agents, guardrail permissions) and `pnpm docs:check` (`tools/lint/check-docs.mjs`).
- **repo:** `.agents/` agent config for Google Antigravity — the same skills exposed as `/fokuslah-*`, the three specialized agents with translated tool policies, a condensed rule pack, and an OpenCode → Antigravity migration map; `.opencode/` kept as the legacy mirror.
- **ui:** Design tokens and `cn` helper, a typed Tabler icon registry with the `<Icon>` component, Iconify Tailwind 4 build-time masks, and a shadcn `Button` (M0-02).
- **web:** Self-hosted Inter and Plus Jakarta Sans fonts; scaffold pages now use the shared `Button` and registry icons (M0-02).
- **shared:** Product enum tuples, tunable limits (§13), error-code catalog, routes, phase flags, notification catalog, habit icon names and pure-domain stubs (M0-03).
- **schemas:** Common helpers (`paginated`, `isoDateTime`, `IdParam`, `ErrorResponse`) plus auth and users schemas (M0-03).
- **contracts:** Realtime event-name catalog for the Socket.IO surface (M0-03).

### Changed

- **docs:** Planned Android focus lock now snoozes original notifications instead of cancelling and summarizing them. Per-app sound/notification exceptions are independent of app access; shipment requires a tested, disclosed maximum redelivery lag (CR-0010).
- **docs:** The Android companion (M8) moves into Phase 1 beside M3 and ships with `v1.0.0`; Android blocking stays behind its own flag. The optional P2 Android extras (app profiles, pickup, status widget) ship in a later Phase 2 milestone (CR-0013, CR-0014).
- **docs:** The webcam monitors face and gaze only; hand activity and a held phone come only from the Android camera companion (CR-0013).
- **docs:** Hand monitoring now follows the tested prototype: whole-hand and finger motion against a two-step calibration, a phone counts only when held, missing hands show a hint instead of a violation, and calibrations no longer expire — short check windows at the start of monitoring, after breaks and after a phone reconnects confirm hand detection instead; a phone without a usable calibration reports itself as uncalibrated, and each phone camera gets its own private realtime channel (CR-0012).
- **docs:** The Android companion keeps its Phase 1 camera and enforcement scope and regains the Phase 2 app-profile, pickup and status-widget extras as milestone M14 (CR-0014).
- **web:** Upgraded to Next.js 16, React 19.3, Tailwind CSS 4 (CSS-first theme) and Zod 4 with `@hookform/resolvers` v7 (M0-02).
- **repo:** Removed the scaffold project/team modules, tables, schemas, contracts, routes and hand-written SDK client; the product is individual-user only (M0-03).
- **docs:** Planned SCREEN checks now respond to visual changes, with a heartbeat and independent fresh confirmation instead of fixed polling (CR-0003).
- **docs:** Planned sensitive-page suppression stops sampling without a distraction penalty; browser context is a separate, transient opt-in (CR-0003).
- **docs:** Planned optional in-page nudges dismiss without blocking or changing session accounting (CR-0003).
- **docs:** Roadmap plans screen monitoring and browser enforcement for one v1 release; Android enforcement remains in v2 (CR-0002).
- **docs:** Screen monitoring spec requires a ready extension only for SCREEN sessions; confirmed loss pauses without a distraction penalty until reconnect and explicit resume (CR-0002).
- **docs:** Rewrote business rules, feature specifications (Phases 1–5), architecture, and engineering standards to match the product scope; added ADRs 0007–0018.
- **docs:** Product vision, scope, user journeys, and success metrics now describe an individual-focused product with motivation through social features.
- **docs:** Commit-convention scopes now use workspace names.
- **ci:** Commit lint accepts the `guidelines` scope for root contributor documents (M0-08).
- **docs:** Roadmap renumbered: calendar is milestone M5; Phase 1 ends at M6.
- **api:** Auth verification, reset and password-changed emails now go through the notification service (catalog, templates, queue) instead of a private mailer (M1-02).
- **api:** Task management with a 2000-task limit, ordering and reordering, completion timestamps, future-block cancellation, task detail and the session task-panel endpoint (M2-02).
- **api:** Focus sessions: start with task selection and monitoring-consent/calibration checks, pause/resume/extend/skip-break/advance/end/claim-host, session task changes, host-only commands behind `SESSION_NOT_HOST`, distraction ingestion with idempotent upserts and a 5 min late-flush window, server-authoritative metrics with per-task attribution, `daily_stats` and goal re-evaluation on end, and a watchdog that pauses host-lost sessions after 120 s and abandons after 6 h/12 h (M2-03).
- **api:** Realtime focus-session events: authenticated `session:host` and `session:heartbeat` inbound handlers plus `session:updated` and `session:ended` broadcasts to the user room (M2-03).
- **sdk:** Focus-session operations and typed realtime payloads in the regenerated OpenAPI contract and TypeScript SDK (M2-03).
- **web:** `/tasks` list with quick-add, complete/reopen, filters and accessible reordering in English, Malay and Simplified Chinese (M2-02).
- **shared:** Session productivity metrics (focus/violation/productive time, per-task attribution), the Pomodoro session state machine, elapsed-goal fraction and editable session defaults, validated by the mandatory V1–V9 vectors (M2-01).
- **repo:** Automated suites now run against a disposable `redis-test` Docker container (port 6380, database 15) that the API and web harnesses flush automatically — no shared development Redis state (CR-0008).

### Removed

- **docs:** The browser phone camera companion page is no longer built; it remains a documented backup plan (CR-0013).
- **docs:** Feature specs `projects.md`, `teams.md`, and `ai.md` (replaced by `planner.md` and `calendar.md`).

### Fixed

- **api:** Unknown `X-Client-Type` headers answer `400 VALIDATION_FAILED` instead of being cast, concurrent duplicate registrations answer `409 AUTH_EMAIL_TAKEN` instead of `500`, `@ClientTypes` restrictions read the signed token claim instead of the header, and unverified or pending-deletion accounts can still sign out (M1-01).
- **api:** Live session metrics and paused phase time are whole seconds, so starting or pausing a focus session milliseconds after a phase start no longer fails with `500 INTERNAL_ERROR` (M2-04).
- **sdk:** The generated contract and TypeScript types accept a well-formed `termsVersion` string instead of pinning the current version (M1-01).

### Security

- **api:** `JWT_ACCESS_SECRET` is now required in every environment (single line, at least 32 bytes); the built-in development default is rejected, so a deployment can no longer start with a publicly known signing key (M1-01).

## [0.1.0] - 2026-11-30

### Added

- Initial project scaffolding for Stuck Queue Valley.
- Monorepo structure using Turborepo and pnpm workspaces.
- Standardized documentation in `docs/` covering product, business, architecture, standards, features, and ADRs.
- Applications: `web` (Next.js), `api` (NestJS), `extension` (WebExtension), `android` (Kotlin).
- Shared packages: `@fokuslah/schemas`, `@fokuslah/db`, `@fokuslah/shared`, `@fokuslah/contracts`, `@fokuslah/sdk`, `@fokuslah/ui`, `@fokuslah/config`.
- CI/CD workflow templates and Docker Compose configuration.
