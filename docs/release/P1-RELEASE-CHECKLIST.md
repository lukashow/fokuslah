# P1 (v1.0.0) Release Checklist

> Human-owned release gate. Agents prepare evidence and assets but never tag, push, deploy, or enable a feature flag.

## 1. Entry gates (must all be green)

- [ ] Joint M3 + M8 acceptance signed off (Android companion end-to-end per ROADMAP).
- [ ] Joint M4 + M7 acceptance signed off (browser capture/lifecycle and browser-on/Android-off isolation).
- [ ] M8-03 and M8-04 Done (Android store readiness and signed AAB).
- [ ] Every P1 acceptance criterion (`AC-AUTH-*`, `AC-USR-*`, `AC-SES-*`, `AC-ATT-*`, `AC-SCR-*`, `AC-TLS-*`, `AC-NTF-*`, `AC-CAL-*`, `AC-ANL-*`, `AC-DEV-*`, `AC-ENF-*`) mapped to a passing test or an approved manual checklist.
- [ ] `FEATURE_BROWSER_ENFORCEMENT`, `FEATURE_ENFORCEMENT`, and later-phase flags remain off by default.

- [ ] CR-0021: review signature privacy and held-out missed/extra transitions, named minimum-device browser results and kernel p95 versus capture costs. Until cleared use bound heartbeat-only. Verify zero model traffic, private-page suppression, native picker cancel/retry and timeline localization.

## 2. Repository checks

- [ ] `pnpm install --frozen-lockfile`
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm format:check`
- [ ] `pnpm test`, `pnpm test:e2e:api`, `pnpm test:e2e:web`, `pnpm test:e2e:extension`
- [ ] `pnpm generate:check`, `pnpm i18n:check`, `pnpm docs:check`
- [ ] Android `:app:testDebugUnitTest`, `:app:assembleDebug`, `:app:lint`, `:app:connectedDebugAndroidTest`
- [ ] Clean-room migration from an empty database plus the seed runs successfully.

## 3. Privacy and security review

- [ ] `docs/standards/security.md` §10 checklist completed for the release.
- [ ] `no-external-requests` journey passes for landing, auth, dashboard, calendar, session, analytics and settings, allowing only the API/realtime origin and the user-set YouTube embed.
- [ ] Camera frames never leave the device; screen frames are never stored or logged.
- [ ] Push/email payloads contain no titles, metrics or other personal content (NR-06 snapshot).
- [ ] Logs, traces and test artifacts contain no secrets, tokens, images or document text.
- [ ] Backups are encrypted and keys are stored separately.

## 4. Accessibility and i18n

- [ ] WCAG 2.1 AA scans (axe) on the primary P1 screens with zero serious/critical findings.
- [ ] en/ms/zh-CN key parity and no missing UI translations.
- [ ] Keyboard-only navigation and visible focus on the session, calendar and settings flows.
- [ ] Reduced-motion behavior verified for backgrounds, landing motion and timers.

## 5. Release assets

- [ ] Web and API production images built from the tagged commit and scanned for vulnerabilities.
- [ ] Database migration runbook and rollback tag verified against a production-like dump.
- [ ] Chrome and Firefox extension packages built, versioned and store listings ready.
- [ ] Android signed AAB built with the release keystore and store disclosures approved.
- [ ] `docs/CHANGELOG.md` `[Unreleased]` finalized for `v1.0.0`.
- [ ] `deploy/.env.production.example` reviewed and secrets supplied out of band.

## 6. Cutover

- [ ] Human creates the `v1.0.0` tag (agents never tag or push).
- [ ] Images and artifacts are published by CI, not by an agent.
- [ ] Migration runs before the new API starts; health checks pass.
- [ ] Smoke checks: register/verify, start session, pause/resume, habit check-in, calendar, push opt-in, export/deletion cancel.
- [ ] Rollback rehearsal: previous image tag starts against the migrated database.
