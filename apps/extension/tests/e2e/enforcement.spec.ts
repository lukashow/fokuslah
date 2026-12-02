import { chromium, expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { MailpitClient } from '../../../api/tests/fixtures/mailpit';
import { startSites } from './local-sites';
import { apiUrl, withTestApi } from './test-server';
import { verifyPrivateSites } from './verify-private-sites';
import { verifyLauncher } from './verify-launcher';
import { verifyScreenPair } from './screen-pairing-fixture';

for (const [browserEnabled, locale] of [
  [true, 'en'],
  [true, 'ms'],
  [true, 'zh-CN'],
  [false, 'en'],
] as const) {
  test(
    browserEnabled
      ? 'AC-ENF-02…04/15: packaged blocking and localized launcher (' + locale + ')'
      : 'Default-off browser enforcement offers no nudge permission or settings link after real extension sign-in',
    async () => {
      test.setTimeout(180_000); // Includes a cold Nest + browser startup; enforcement assertions retain their own 3s budgets.
      const built = process.env.FOKUSLAH_QA_PACKAGE;
      if (!built) throw new Error('QA build is missing');
      const path = resolve(built);
      const tmp = await mkdtemp(join(tmpdir(), 'fokuslah-extension-'));
      try {
        const sites = await startSites(tmp);
        try {
          const ctx = await chromium.launchPersistentContext('', {
            channel: 'chromium',
            headless: true,
            ignoreHTTPSErrors: true,
            args: [
              '--disable-extensions-except=' + path,
              '--load-extension=' + path,
              '--disable-background-networking',
              '--no-proxy-server',
              '--host-resolver-rules=MAP * 127.0.0.1, EXCLUDE localhost',
            ],
          });
          try {
            const worker = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent('serviceworker'));
            const extension = new URL(worker.url()).protocol + '//' + new URL(worker.url()).host;
            await withTestApi(extension, browserEnabled, async () => {
              const email = 'm7-03-' + randomUUID() + '@example.test',
                password = 'Study-' + randomUUID();
              let token = '';
              async function request(
                route: string,
                data: Record<string, unknown>,
                method = 'POST',
              ) {
                const res = await fetch(apiUrl + route, {
                  method,
                  headers: {
                    'Content-Type': 'application/json',
                    'X-Client-Type': 'WEB',
                    ...(token ? { Authorization: 'Bearer ' + token } : {}),
                  },
                  body: JSON.stringify(data),
                });
                if (!res.ok) throw new Error(method + ' ' + route + ' returned ' + res.status);
                return res.json();
              }
              await request('/auth/register', {
                email,
                password,
                displayName: 'Browser QA',
                locale,
                termsVersion: '2026-11-01',
                acceptTerms: true,
              });
              const mail = new MailpitClient(process.env.MAILPIT_URL_TEST);
              await expect
                .poll(async () => (await mail.messageIds(email)).length, { timeout: 10000 })
                .toBeGreaterThan(0);
              const [id] = await mail.messageIds(email);
              const raw = await mail.readRaw(id!);
              const match = /verify-email\?token=([A-Za-z0-9_-]+)/.exec(
                raw.replace(/=\r?\n/g, '').replace(/=3D/g, '='),
              );
              if (!match) throw new Error('Verification message missing link');
              token = (await request('/auth/verify-email', { token: match[1] })).accessToken;
              if (browserEnabled) {
                await request('/distraction-targets', {
                  type: 'DOMAIN',
                  value: 'youtube.com',
                  category: 'VIDEO_STREAMING',
                  blockInFocusMode: true,
                });
                await request('/web-allowlist', { domain: 'notion.so' });
                await request(
                  '/enforcement/settings',
                  { focusModeEnabled: true, webStrategy: 'BLOCKLIST' },
                  'PATCH',
                );
              }
              const popup = await ctx.newPage();
              await popup.goto(extension + '/popup.html');
              await popup.getByLabel('Email', { exact: true }).fill(email);
              await popup.getByLabel('Password', { exact: true }).fill(password);
              await popup.getByRole('button', { name: 'Sign in', exact: true }).click();
              if (!browserEnabled) {
                await expect(popup.getByRole('button', { name: 'Open Fokuslah!' })).toBeVisible();
                await expect(
                  popup.getByRole('button', { name: 'Blocking settings', exact: true }),
                ).toHaveCount(0);
                // A valid access token by itself does not authorize the gated browser feature.
                const options = await ctx.newPage();
                await options.goto(extension + '/options.html');
                await expect(options.getByText('Signed in', { exact: true })).toBeVisible({
                  timeout: 20000,
                });
                await expect(options.getByRole('heading', { name: 'Private sites' })).toHaveCount(
                  0,
                );
                for (const key of ['openSettings', 'grant', 'nudgeOn'] as const) {
                  const label = await worker.evaluate((k) => chrome.i18n.getMessage(k), key);
                  await expect(
                    options.getByRole('button', { name: label, exact: true }),
                  ).toHaveCount(0);
                }
                const result = await options.evaluate(() =>
                  chrome.runtime.sendMessage({ type: 'PREFERENCE', nudge: true }),
                );
                expect(result).toMatchObject({ ok: false, code: 'FEATURE_DISABLED' });
                expect(
                  await worker.evaluate(() => chrome.declarativeNetRequest.getDynamicRules()),
                ).toHaveLength(0);
                expect(
                  await worker.evaluate(() =>
                    chrome.permissions.contains({ permissions: ['scripting', 'webNavigation'] }),
                  ),
                ).toBe(false);
                return;
              }
              await expect(popup.getByText('Connected', { exact: true })).toBeVisible({
                timeout: 15000,
              });
              await test.step('M7-04: a real bound browser reports privacy without page identity', () =>
                verifyScreenPair(ctx, token));
              await test.step('M7-05: account nudge opt-in and repeal reach this installation without granting scripting', async () => {
                const options = await ctx.newPage();
                await options.goto(extension + '/options.html');
                if (locale === 'en') await verifyPrivateSites(ctx, options);
                const snapshot = () =>
                  options.evaluate(async () => {
                    const reply = await chrome.runtime.sendMessage({ type: 'SNAPSHOT' });
                    return {
                      account: reply.snapshot?.nudgeAccountEnabled,
                      effective: reply.snapshot?.nudge,
                    };
                  });
                const toggle = (enabled: boolean) =>
                  request('/users/me/preferences', { browserNudgesEnabled: enabled }, 'PATCH');
                await expect.poll(snapshot).toEqual({ account: false, effective: false });
                await toggle(true);
                await expect.poll(snapshot).toEqual({ account: true, effective: false });
                const reminderSection = options
                  .locator('section')
                  .filter({ has: options.getByRole('heading', { name: 'Account reminders' }) });
                await expect(reminderSection.getByText('On', { exact: true })).toBeVisible({
                  timeout: 12000,
                });
                await expect(
                  reminderSection.getByRole('button', { name: 'Blocking settings' }),
                ).toBeVisible();
                await expect(reminderSection.getByRole('switch')).toHaveCount(0);
                await toggle(false);
                await expect.poll(snapshot).toEqual({ account: false, effective: false });
                await options.close();
              });
              expect(
                await worker.evaluate(() =>
                  chrome.permissions.contains({ permissions: ['scripting', 'webNavigation'] }),
                ),
              ).toBe(false);
              const rules = () =>
                worker.evaluate(
                  async () => (await chrome.declarativeNetRequest.getDynamicRules()).length,
                );
              const start = await request('/focus-sessions', {
                name: 'Study',
                category: 'STUDY',
                connectionId: 'qa-host',
                timerConfig: {
                  preset: 'CLASSIC',
                  focusMinutes: 25,
                  shortBreakMinutes: 5,
                  longBreakMinutes: 15,
                  cyclesBeforeLongBreak: 4,
                  plannedCycles: 1,
                  autoStartBreaks: true,
                  autoStartFocus: true,
                },
                monitoringConfig: {
                  components: [],
                  handSource: 'WEBCAM',
                  violationGraceSeconds: 10,
                  autoPauseOnViolation: true,
                  handIdleThresholdSeconds: 120,
                  screenHeartbeatSeconds: 60,
                  alertTypes: [],
                },
              });
              await expect
                .poll(rules, { timeout: 3000, intervals: [25, 50, 100] })
                .toBeGreaterThan(0);
              await verifyLauncher(ctx, popup, locale, start.id);
              const tab = await ctx.newPage();
              async function visit(host: string, blocked: boolean) {
                const url = 'https://' + host + ':' + sites.port + '/test';
                await tab.goto(url, { waitUntil: 'commit' }).catch((error: Error) => {
                  if (!/ERR_BLOCKED_BY_CLIENT|ERR_ABORTED/.test(error.message)) throw error;
                });
                if (blocked) {
                  await expect(tab).toHaveURL(new RegExp('^' + extension + '/blocked\\.html'));
                  await expect(
                    tab.getByRole('heading', { name: 'This site is blocked' }),
                  ).toBeVisible();
                  await expect(
                    tab.getByRole('button', { name: 'Request emergency unlock' }),
                  ).toBeVisible();
                } else {
                  await expect(tab).toHaveURL(url);
                  await expect(tab.locator('body')).toHaveText('Fokuslah local destination');
                }
              }
              await visit('m.youtube.com', true);
              await visit('google.com', false);
              await request('/enforcement/settings', { webStrategy: 'ALLOWLIST' }, 'PATCH');
              await expect
                .poll(
                  () =>
                    worker.evaluate(async () =>
                      (await chrome.declarativeNetRequest.getDynamicRules()).some(
                        (r) => r.action.type === 'redirect' && !r.condition.requestDomains,
                      ),
                    ),
                  { timeout: 3000 },
                )
                .toBe(true);
              await visit('reddit.com', true);
              await visit('notion.so', false);
              await visit('127.0.0.1', false);
              await request('/focus-sessions/' + start.id + '/end', {});
              await expect.poll(rules, { timeout: 3000, intervals: [25, 50, 100] }).toBe(0);
              await visit('m.youtube.com', false);
              await popup.getByRole('button', { name: 'Sign out', exact: true }).click();
              await expect(popup.getByLabel('Email', { exact: true })).toBeVisible();
            });
          } finally {
            await ctx.close();
          }
        } finally {
          await sites.close();
        }
      } finally {
        await rm(tmp, { recursive: true, force: true });
      }
    },
  );
}
