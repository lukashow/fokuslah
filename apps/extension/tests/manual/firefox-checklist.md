# Firefox MV3 acceptance checklist — M7-03

**Record before running:** date, Firefox version/channel, OS, extension commit, tester, locale,
and one of Pass / Fail / NotRun for each row. A Firefox build, a unit test, or Chromium
automation is not a Firefox interaction pass. Do not record account credentials, page titles,
full browsing URLs or page contents in the evidence.

### Isolated native presenter check (not the manual release sign-off)

On 2026-12-02 the packaged QA presenter rendered on a real eligible document in Playwright
Firefox 159, dismissed via keyboard and disappeared on SPA navigation. The separate QA extension
uses a fresh profile, native temporary add-on installation and a locally fulfilled test origin;
its synthetic episode source is never included in the production manifest, popup or background.
To repeat, install the pinned test browser (`pnpm --filter @fokuslah/extension exec playwright install firefox`),
set `$env:FOKUSLAH_FIREFOX_QA='1'`, then run
`pnpm --filter @fokuslah/extension exec playwright test tests/e2e/nudge.spec.ts`.

Firefox 159 omits Chromium’s `frameType` and `documentLifecycle` in the top-frame result.
Only the Firefox build may confirm the same document a second way: Gecko's
[document ID lookup](https://github.com/mozilla-firefox/firefox/blob/main/toolkit/components/extensions/ExtensionDocumentId.sys.mjs#L85-L104)
rejects non-current window globals; its [webNavigation implementation](https://github.com/mozilla-firefox/firefox/blob/main/toolkit/components/extensions/parent/ext-webNavigation.js#L250-L280)
rejects mismatched tab/frame IDs. Both lookups must match the current URL and document ID,
and the second must report no parent. Injection **always** targets the verified document ID;
missing or contradictory evidence means no injection. Neither the automated result nor this
browser-specific check establishes a live M7-04 host binding.

## Prepare a disposable test installation

From the repository root, with the pinned Node/pnpm versions:

```powershell
pnpm install --frozen-lockfile
pnpm exec turbo run build --filter=@fokuslah/extension^...
pnpm --filter @fokuslah/extension build:firefox
```

1. Use a **fresh Firefox profile**. In `about:debugging#/runtime/this-firefox`, select
   **Load Temporary Add-on** and load `apps/extension/.output/firefox-mv3/manifest.json`.
   Pin Fokuslah! to the toolbar. Note the temporary **Internal UUID** (not the add-on ID).
2. For authenticated cases, point the **build** at a dedicated first-party test web/API/socket
   origin using `WXT_WEB_APP_URL`, `WXT_API_URL` (including the API prefix) and
   `WXT_REALTIME_URL`. Use a verified disposable account. Permit that build's exact
   `moz-extension://<internal-uuid>` origin in the test API and socket allowlists.
   The isolated browser-enforcement test process needs `FEATURE_BROWSER_ENFORCEMENT=true`;
   keep Android enforcement off. Never change default flags, a shared environment, or production.
3. Use local test destinations and a **timer-only** focus session for blocking tests; the
   separate SCREEN readiness/episode source is not supplied by M7-03. The Chromium control
   command is `pnpm test:e2e:extension` (requires migrated test Postgres, dedicated Redis,
   Mailpit and the Playwright Chromium installation); it does not drive this Firefox checklist.

## Baseline, authentication and navigation

| Case                       | Firefox operator actions and expected result                                                                                                                                                                                                                                                                                                                                                         | Result |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| Install / localization     | Inspect the popup and options. In English, Malay and Simplified Chinese Firefox profiles, verify the localized page headings, keyboard-accessible labels and controls. Options opens in its own tab. The action and pages use bundled assets; no remote fonts, icons, scripts or styles.                                                                                                             | NotRun |
| Independent permissions    | Before login, withhold site access and open Options from the popup; verify repair is reachable. After login, revoke required site access and verify Permission needed until repaired. Options must show the actual grant state, not a false success. Grant site access explicitly; do **not** grant nudge permissions. Blocking below must work with only baseline site access.                      | NotRun |
| Registration / idempotency | Sign in from the popup; observe Connected. Reload the temporary add-on or suspend/wake the background, then open the popup again. In the test account's device list/API verify a single stable browser installation for that owner. Sign out and verify rules clear; sign back in and verify the same installation is not duplicated. A revoked device must not silently re-register.                | NotRun |
| AC-ENF-15 launcher         | With an active session, keyboard-open Focus (localized `/focus`) and Blocking Settings (localized `/settings/blocking`). Check no timer, session actions, lock cards or daily progress on popup/Options. Pause/resume/end on **web**. Check Connected, Disconnected and Permission needed separately, plus hidden settings with browser enforcement off.                                             | NotRun |
| AC-ENF-02                  | Configure Focus Mode / BLOCKLIST for `youtube.com`. Start a session; within 3 seconds open the local test destination for `m.youtube.com`: redirected to the bundled blocked page. The local control for `google.com` loads. An eligible verified redirect can show the target, remaining time, and Back to focus; a pasted or forged blocked-page link grants no site identity or unlock authority. | NotRun |
| AC-ENF-03                  | Switch to ALLOWLIST with `notion.so`. The local `reddit.com` test destination redirects; `notion.so` and the configured Fokuslah! app remain accessible. No nudge appears on a DNR redirect.                                                                                                                                                                                                         | NotRun |
| AC-ENF-04                  | End the active session with no independent daily lock. Within 3 seconds the focus rules disappear and the previously blocked destination loads. Repeat after a worker wake; an expired state must not keep a lock alive.                                                                                                                                                                             | NotRun |
| Emergency unlock / privacy | From a **verified** redirect submit a wrong and then the correct account-language confirmation phrase. Only a successful server response unlocks. Inspect the disposable API's intercept records: only allowed domain metadata and deduplicated attempts, no raw URL/title. Do not copy raw request data into the report.                                                                            | NotRun |

## AC-ENF-11 — optional in-page reminder

| Case                           | Firefox operator actions and expected result                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Result                                                       |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Deny / grant / revoke          | With account reminders enabled on the web, use **Grant browser permission** in Options. Reject once; blocking/settings still work. Accept on a second explicit click; Firefox grants only the optional scripting and navigation access beyond baseline. Use **Revoke browser permission**; confirm the web account setting stays on, optional grants are removed, and baseline site access and blocking remain. Also revoke just one optional permission via Firefox; Options must disclose a partial grant and allow withdrawal of the remaining permission even after account opt-out. Revoke both via Firefox; the UI and background must honor revocation without another injection. | NotRun                                                       |
| No live episode                | With permission granted but **no verified bound episode**, visit a normal test site. No banner or injected page code. Manually opening a page or creating a test session is not evidence of a confirmed distracting episode.                                                                                                                                                                                                                                                                                                                                                                                                                                                             | NotRun                                                       |
| Confirmed episode and teardown | With a trusted bound-host episode source, trigger one confirmed distracting episode on an eligible active top-level test document. Verify one localized, dismissible banner even on repeat delivery; no details from the page or task. Repeat on navigation, recovery, pause, disconnect, revocation and session end: banner removed, never reinjected from stale evidence. No injection on private, sensitive, unknown, unsupported, subframe, background or DNR-blocked documents. No intercept or session/violation mutation from presentation.                                                                                                                                       | NotRun — requires a trusted test fixture or the M7-04 source |

Remove the temporary add-on, close the disposable Firefox profile and stop the isolated test
processes. Do not clear a shared database or remove Docker volumes.

## M7-04 bound SCREEN checklist (Firefox; not implied by the package build)

Use the isolated configuration above, a disposable account and synthetic pages (no real private content). Record the browser version and actual result after each case.

| Case                        | Operator action and expected result                                                                                                                                                                                                                                                                                                                                           | Result  |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| Same browser only           | Open SCREEN setup. A second browser signed into the same account cannot make the first ready. With the first installation signed in and permitted, retry; a timer-only session needs neither the extension nor a picker.                                                                                                                                                      | Not run |
| Private navigation          | In Options add a synthetic private domain with Enter; reload and verify it is listed. During SCREEN, switch to it, a sign-in route, then a browser-internal or indeterminate tab. No domain, frame, confirmation, nudge or recovery is sent. Return to an eligible page: capture restarts from a fresh baseline. Use the domain’s Remove button and reload to verify removal. | Not run |
| Foreground and stale data   | Move focus away from the browser or navigate while a sampling request is in flight. No positive stale permission or old domain is reused. Switching to an eligible distracting target for longer than grace can produce one site violation.                                                                                                                                   | Not run |
| Reconnect                   | Disconnect the bound installation's last socket. Timer pauses once and screen checks stop without a distraction. Reconnect: Resume remains explicit.                                                                                                                                                                                                                          | Not run |
| Separate context permission | Turn live enrichment off/on and revoke it. Browser permission or site matching alone never enables it. Without independently proved matching documents no title/context/banner may appear, including on an otherwise supported domain.                                                                                                                                        | Not run |
