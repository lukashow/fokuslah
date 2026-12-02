import AxeBuilder from '@axe-core/playwright';
import { writeFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { EMERGENCY_UNLOCK_PHRASES, LOCALES } from '@fokuslah/shared';
import en from '../../messages/en.json';
import ms from '../../messages/ms.json';
import zh from '../../messages/zh-CN.json';
import { blockingOwner } from './fixtures/blocking-owner';

const messages = { en, ms, 'zh-CN': zh };
const counts = new WeakMap<Page, Map<string, number>>();
const enabled = ['true', '1'].includes(process.env.NEXT_PUBLIC_FEATURE_BROWSER_ENFORCEMENT ?? '');
test.use({ trace: 'off' }); // These are real signed sessions. Do not retain cookies, phrases or mail.

function networkChecks(page: Page, origin: string) {
  const perPath = new Map<string, number>();
  counts.set(page, perPath);
  const prohibited = new Set<string>(),
    blockingReads = new Set<string>(),
    throttled = new Set<string>();
  const inspect = (raw: string) => {
    const url = new URL(raw);
    if (!['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol)) return;
    if (url.protocol === 'ws:') url.protocol = 'http:';
    if (url.protocol === 'wss:') url.protocol = 'https:';
    const path = url.pathname;
    if (
      url.origin !== origin &&
      !(
        url.origin === 'http://127.0.0.1:4317' &&
        path === '/socket.io/' &&
        url.searchParams.get('EIO') === '4'
      )
    )
      prohibited.add(url.origin + path);
    if (
      /^\/api\/v1\/(?:android-|pairings?(?:\/|$)|lockdown)/.test(path) ||
      /ANDROID|DISTRACTING_APPS/.test(url.searchParams.get('kind') ?? '')
    )
      prohibited.add(path);
    if (
      /^\/api\/v1\/(?:enforcement\/|web-allowlist|distraction-targets|devices\/browser-installations)/.test(
        path,
      )
    )
      blockingReads.add(path);
  };
  page.context().on('request', (r) => {
    inspect(r.url());
    const u = new URL(r.url());
    if (u.origin === origin && u.pathname.startsWith('/api/v1/')) {
      const key =
        r.method() +
        ' ' +
        u.pathname.replace(/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/gi, ':id');
      perPath.set(key, (perPath.get(key) ?? 0) + 1);
    }
  });
  page.on('websocket', (s) => inspect(s.url()));
  page.on('response', (response) => {
    const resource = new URL(response.url()).pathname.match(
      /^\/api\/v1\/(distraction-targets|web-allowlist|presets|enforcement|users|focus-sessions)(?:\/|$)/,
    )?.[1];
    if (resource && response.status() === 429) throttled.add(resource);
  });
  return { prohibited, blockingReads, throttled };
}

test.afterEach(async ({ page }, info) => {
  const observed = counts.get(page);
  if (observed && info.status !== info.expectedStatus) {
    const path = info.outputPath('browser-api-request-counts.json');
    await writeFile(path, JSON.stringify(Object.fromEntries(observed), null, 2));
    await info.attach('browser-api-request-counts', {
      path,
      contentType: 'application/json',
    });
  }
});

if (!enabled) {
  test('M7-05 default off: hidden navigation and direct route makes no blocking requests', async ({
    page,
    baseURL,
  }) => {
    const origin = new URL(baseURL ?? '').origin,
      net = networkChecks(page, origin);
    const owner = await blockingOwner(page, 'en');
    await page.goto('/en/settings/preferences');
    await expect(page.getByRole('main')).toBeVisible();
    await expect(page.locator('a[href$="/settings/blocking"]')).toHaveCount(0);
    const direct = await page.goto('/en/settings/blocking');
    // Next can send a streamed 200 before a server notFound(); check the *rendered* surface too.
    expect(direct?.ok() || direct?.status() === 404).toBe(true);
    if (direct?.status() !== 404)
      await expect(page.getByRole('heading', { name: '404', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: en.blocking.title })).toHaveCount(0);
    expect([...net.blockingReads]).toEqual([]);
    expect([...net.prohibited]).toEqual([]);
    await owner.checkBrowserFeatureDisabled();
  });
} else {
  for (const locale of LOCALES) {
    test(`M7-05 ${locale}: full browser-only settings, independent consents and accessible unlocks`, async ({
      page,
      baseURL,
    }) => {
      test.setTimeout(120_000);
      expect(['true', '1']).not.toContain(process.env.NEXT_PUBLIC_FEATURE_ENFORCEMENT ?? '');
      const net = networkChecks(page, new URL(baseURL ?? '').origin),
        owner = await blockingOwner(page, locale);
      const m = messages[locale],
        t = m.blocking,
        l = m.blockingLists;
      if (locale === 'ms') await page.setViewportSize({ width: 390, height: 844 });
      await page.goto('/' + locale + '/settings/blocking');
      const main = page.getByRole('main'),
        focus = main.getByRole('checkbox', { name: t.focus, exact: true }),
        daily = main.getByRole('checkbox', { name: t.daily, exact: true }),
        temp = main.getByRole('button', { name: t.temporary, exact: true });
      await expect(main.getByRole('heading', { name: t.title, level: 1 })).toBeVisible();
      await expect(page.locator('html')).toHaveAttribute('lang', locale);
      await expect(daily).toBeDisabled();
      await expect(daily).toHaveAccessibleDescription(t.prerequisite);
      await expect(main.getByText(t.noInstallations, { exact: true })).toBeVisible();
      const name = await owner.registerBrowser();
      await main.getByRole('button', { name: t.refresh }).click();
      await expect(main.getByRole('listitem').filter({ hasText: name })).toContainText(
        t.registered,
      );
      // Initial settings have no focus lock and no goal. Space must work without a pointer.
      await focus.focus();
      await focus.press('Space');
      await expect(focus).toBeChecked();
      await owner.setDaily(60);
      // As if the owner edited their goal in another tab: this page must update live.
      await expect(daily).toBeEnabled();
      await expect(focus).toBeChecked();
      await daily.click();
      await expect(daily).toBeChecked();
      await main.getByRole('radio', { name: t.allowlist }).click();
      await expect
        .poll(() => owner.get('/enforcement/settings'))
        .toMatchObject({
          focusModeEnabled: true,
          dailyAccountabilityEnabled: true,
          webStrategy: 'ALLOWLIST',
        });
      await main.getByRole('radio', { name: t.blocklist }).click();
      await expect
        .poll(() => owner.get('/enforcement/settings'))
        .toMatchObject({ webStrategy: 'BLOCKLIST' });

      const block = main.getByRole('region', { name: l.blockTitle }),
        allow = main.getByRole('region', { name: l.allowTitle });
      for (const [region, domain, preset, expected] of [
        [block, 'example.org', m.presets['video-streaming'], 'youtube.com'],
        [allow, 'example.net', m.presets.notion, 'notion.so'],
      ] as const) {
        await region.getByRole('textbox', { name: l.domain }).fill('www.' + domain);
        await region.getByRole('button', { name: l.add }).click();
        await expect(region.getByText(domain, { exact: true })).toBeVisible();
        await region
          .getByRole('combobox', { name: m.catalog.targets.preset })
          .selectOption({ label: preset });
        await region.getByRole('button', { name: m.catalog.targets.copy }).click();
        await expect(region.getByText(expected, { exact: true })).toBeVisible();
      }
      const firstFlag = block.getByRole('checkbox', {
          name: l.focusFlag.replace('{domain}', 'example.org'),
        }),
        secondFlag = block.getByRole('checkbox', {
          name: l.dailyFlag.replace('{domain}', 'example.org'),
        });
      await expect(firstFlag).toBeChecked();
      await expect(secondFlag).not.toBeChecked();
      await secondFlag.click();
      await expect(secondFlag).toBeChecked();
      await firstFlag.click();
      await expect(firstFlag).not.toBeChecked();
      await expect
        .poll(() => owner.get('/distraction-targets'))
        .toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              value: 'example.org',
              blockInFocusMode: false,
              blockUntilDailyGoal: true,
            }),
          ]),
        );
      await block
        .getByRole('button', { name: m.catalog.targets.remove.replace('{value}', 'example.org') })
        .click();
      await allow
        .getByRole('button', { name: m.catalog.targets.remove.replace('{value}', 'example.net') })
        .click();
      await expect(block.getByText('example.org', { exact: true })).toHaveCount(0);
      await expect(allow.getByText('example.net', { exact: true })).toHaveCount(0);
      const nudge = main.getByRole('switch', { name: t.privacy.nudgeTitle }),
        grant = main.getByRole('button', { name: m.screen.settings.enrichmentGrant }),
        revoke = main.getByRole('button', { name: m.screen.settings.enrichmentRevoke });
      await expect(nudge).not.toBeChecked();
      await nudge.focus();
      await nudge.press('Space');
      await expect(nudge).toBeChecked();
      await grant.click();
      await expect(revoke).toBeVisible();
      await revoke.click();
      await expect(grant).toBeVisible();
      await expect(nudge).toBeChecked();
      await grant.click();
      await expect(revoke).toBeVisible();
      await nudge.click();
      await expect(nudge).not.toBeChecked();
      await expect(revoke).toBeVisible();
      await revoke.click();
      await expect(grant).toBeVisible();
      await expect
        .poll(() => owner.get('/users/me/preferences'))
        .toMatchObject({
          browserNudgesEnabled: false,
          browserEnrichmentConsentAt: null,
          screenConsentAt: null,
        });
      await expect(temp).toBeDisabled();
      const session = await owner.start();
      await expect(temp).toBeDisabled();
      await expect
        .poll(() => owner.get('/enforcement/state'))
        .toMatchObject({
          focusLock: { active: true },
          android: { active: false },
        });
      await expect(main).not.toContainText(
        /android|lockdown_failed|phone lockdown|锁定手机|锁定失败|kunci telefon/i,
      );
      await owner.pause(session);
      await expect(temp).toBeEnabled();
      await main.getByRole('combobox', { name: t.minutes }).selectOption('10');
      await temp.click();
      await expect
        .poll(() => owner.get('/enforcement/state'))
        .toMatchObject({ unlock: { kind: 'TEMPORARY_UNLOCK' } });
      const open = main.getByRole('button', { name: t.emergency, exact: true }),
        dialog = page.getByRole('dialog', { name: t.emergency });
      await open.click();
      await expect(dialog).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expect(open).toBeFocused();
      await open.press('Enter');
      await expect(dialog).toBeVisible();
      await dialog.getByRole('textbox', { name: t.phrase }).fill('wrong phrase');
      await dialog.getByRole('button', { name: t.confirm }).click();
      await expect(dialog.getByRole('alert')).toHaveText(t.mismatch);
      const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
      expect(
        (await new AxeBuilder({ page }).include('dialog[open]').withTags(tags).analyze())
          .violations,
      ).toEqual([]);
      await dialog.getByRole('textbox', { name: t.phrase }).fill(EMERGENCY_UNLOCK_PHRASES[locale]);
      await dialog.getByRole('button', { name: t.confirm }).click();
      await expect(dialog).toBeHidden();
      await expect
        .poll(() => owner.get('/enforcement/state'))
        .toMatchObject({ unlock: { kind: 'EMERGENCY_UNLOCK' } });
      await expect(main).not.toContainText(
        /android|lockdown_failed|phone lockdown|锁定手机|锁定失败|kunci telefon/i,
      );
      await expect(main.locator('a[href*="android"], a[href*="pairing"]')).toHaveCount(0);
      expect(
        (await new AxeBuilder({ page }).include('main').withTags(tags).analyze()).violations,
      ).toEqual([]);
      expect([...net.prohibited]).toEqual([]);
      expect([...net.throttled]).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      const screenshot = test.info().outputPath('blocking-' + locale + '.png');
      await main.screenshot({ path: screenshot, animations: 'disabled' });
      await test
        .info()
        .attach('blocking-' + locale, { path: screenshot, contentType: 'image/png' });
    });
  }
}
