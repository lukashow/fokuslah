import AxeBuilder from '@axe-core/playwright';
import { writeFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { EMERGENCY_UNLOCK_PHRASES, LOCALES } from '@fokuslah/shared';
import en from '../../messages/en.json';
import ms from '../../messages/ms.json';
import zh from '../../messages/zh-CN.json';
import { counts, enabled, networkChecks } from './fixtures/blocking-network';
import { blockingOwner } from './fixtures/blocking-owner';

const messages = { en, ms, 'zh-CN': zh };
test.use({ trace: 'off' }); // These are real signed sessions. Do not retain cookies, phrases or mail.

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

if (enabled) {
  test('CR-0051 automatic browser controls and goal gating', async ({ page }) => {
    const owner = await blockingOwner(page, 'en');
    await page.goto('/en/settings/distractions');
    const text = en.blocking;
    await expect(page.getByText(text.automaticBrowserPolicy, { exact: true })).toBeVisible();
    await expect(page.getByRole('checkbox', { name: text.focus, exact: true })).toHaveCount(0);
    await expect(page.getByRole('checkbox', { name: text.daily, exact: true })).toHaveCount(0);
    await expect
      .poll(() => owner.get('/enforcement/state'))
      .toMatchObject({
        focusLock: { active: false },
        dailyLock: { active: false, targetMinutes: null },
      });
    await owner.setDaily(60);
    await expect
      .poll(() => owner.get('/enforcement/state'))
      .toMatchObject({
        dailyLock: { active: true, targetMinutes: 60 },
        android: { active: false },
      });
    await owner.start();
    await expect
      .poll(() => owner.get('/enforcement/state'))
      .toMatchObject({
        focusLock: { active: true },
        android: { active: false },
      });
  });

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
      await page.goto('/' + locale + '/settings/distractions');
      const main = page.getByRole('main'),
        focus = main.getByRole('checkbox', { name: t.focus, exact: true }),
        daily = main.getByRole('checkbox', { name: t.daily, exact: true }),
        temp = main.getByRole('button', { name: t.temporary, exact: true });
      await expect(main.getByRole('heading', { name: t.title, level: 1 })).toBeVisible();
      await expect(page.locator('html')).toHaveAttribute('lang', locale);
      await expect(focus).toHaveCount(0);
      await expect(daily).toHaveCount(0);
      await expect(main.getByText(t.automaticBrowserPolicy, { exact: true })).toBeVisible();
      await expect(main.getByText(t.prerequisite, { exact: true })).toBeVisible();
      await expect
        .poll(() => owner.get('/enforcement/state'))
        .toMatchObject({
          dailyLock: { active: false, targetMinutes: null },
        });
      await expect(main.getByText(t.noInstallations, { exact: true })).toBeVisible();
      const name = await owner.registerBrowser();
      await page.reload();
      await expect(main.getByRole('listitem').filter({ hasText: name })).toContainText(t.offline);
      await owner.setDaily(60);
      await expect
        .poll(() => owner.get('/enforcement/state'))
        .toMatchObject({
          dailyLock: { active: true, targetMinutes: 60 },
        });
      const strategy = main.getByRole('radio', { name: t.allowlist });
      await strategy.focus();
      await strategy.press('Space');
      await expect
        .poll(() => owner.get('/enforcement/settings'))
        .toMatchObject({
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
