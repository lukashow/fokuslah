import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { chromium, firefox, expect, test, type BrowserContext } from '@playwright/test';
import type { testDriver } from '../fixtures/nudge/entrypoints/driver/main';
import { fixturePort, installFirefoxNudgeFixture } from './firefox-nudge-fixture';

declare global {
  interface Window {
    qaNudge: typeof testDriver;
  }
}
const fixture = resolve('tests/fixtures/nudge');
async function verifyPresenter(context: BrowserContext, extensionRoot: string) {
  context.setDefaultNavigationTimeout(10000);
  const driver = await context.newPage();
  await driver.goto(new URL('driver.html', extensionRoot).href, { waitUntil: 'domcontentloaded' });
  await context.route('https://nudge.fixture.test/**', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><html><body><main>Fixture</main></body></html>',
    }),
  );
  const page = await context.newPage();
  await page.goto('https://nudge.fixture.test/class');
  await page.bringToFront();
  const banner = page.locator('html > div');
  const confirm = (id: string, eligible = true, stale = false) =>
    driver.evaluate(([i, e, s]) => window.qaNudge.confirm(i, e, s), [id, eligible, stale] as const);
  expect(await confirm('denied', false)).toBe(false);
  expect(await confirm('stale', true, true)).toBe(false);
  await expect(banner).toHaveCount(0);
  expect(await confirm('first')).toBe(true);
  await expect(banner).toBeVisible();
  // The closed shadow root is intentionally inaccessible to the page; dismiss using the
  // keyboard like a user, not a privileged DOM hook.
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(banner).toHaveCount(0);
  expect(await confirm('first')).toBe(false);
  expect(await confirm('second')).toBe(true);
  await expect(banner).toBeVisible();
  await page.evaluate(() => history.pushState({}, '', '/private'));
  await expect(banner).toHaveCount(0);
  await page.goto('https://nudge.fixture.test/class');
  await page.bringToFront();
  expect(await confirm('third')).toBe(true);
  await expect(banner).toBeVisible();
  await driver.evaluate(() => window.qaNudge.clear());
  await expect(banner).toHaveCount(0);
}
function buildFixture(target: 'chrome' | 'firefox') {
  execFileSync(
    process.execPath,
    [resolve('node_modules/wxt/bin/wxt.mjs'), 'build', fixture, '-b', target, '--mv3'],
    { stdio: 'pipe', windowsHide: true },
  );
  return resolve(fixture, '.output/' + target + '-mv3');
}
test('AC-ENF-11 Chromium: real document, keyboard dismiss, navigate and clear', async () => {
  test.setTimeout(90000);
  const extension = buildFixture('chrome');
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    headless: true,
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
  });
  try {
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
    await verifyPresenter(context, worker.url());
  } finally {
    await context.close();
  }
});

test('AC-ENF-11 Firefox: real temporary add-on and isolated test profile', async () => {
  test.skip(
    process.env.FOKUSLAH_FIREFOX_QA !== '1',
    'Optional manual/Firefox gate: install Playwright Firefox, set FOKUSLAH_FIREFOX_QA=1.',
  );
  test.setTimeout(90000);
  const extension = buildFixture('firefox');
  const port = await fixturePort();
  const context = await firefox.launchPersistentContext('', {
    headless: true,
    args: [`--start-debugger-server=${port}`],
    firefoxUserPrefs: {
      'devtools.chrome.enabled': true,
      'devtools.debugger.remote-enabled': true,
      'devtools.debugger.force-local': true,
      'devtools.debugger.prompt-connection': false,
    },
  });
  try {
    await test.step(
      'Install only the disposable QA extension',
      () => installFirefoxNudgeFixture(port, extension),
      { timeout: 12000 },
    );
    await test.step(
      'Check the installed Firefox presenter on the fixture web page',
      async () => {
        await context.route('https://nudge.fixture.test/**', (route) =>
          route.fulfill({
            contentType: 'text/html',
            body: '<!doctype html><html><body>Fixture</body></html>',
          }),
        );
        const page = await context.newPage();
        await page.bringToFront();
        const banner = page.locator('html > div');
        await page.goto('https://nudge.fixture.test/denied');
        await expect(banner).toHaveCount(0);
        await page.goto('https://nudge.fixture.test/class');
        await expect
          .poll(
            () =>
              context
                .pages()
                .map((p) => p.url())
                .find((u) => u.startsWith('about:blank#nudge-qa-')),
            { message: 'Firefox native document-target capability facts' },
          )
          .toMatch(/-shown$/);
        await expect(banner).toBeVisible();
        await page.keyboard.press('Tab');
        await page.keyboard.press('Enter');
        await expect(banner).toHaveCount(0);
        await page.reload();
        await expect(banner).toBeVisible();
        await page.evaluate(() => history.pushState({}, '', '/private'));
        await expect(banner).toHaveCount(0);
        await page.goto('https://nudge.fixture.test/stale');
        await expect
          .poll(() =>
            context
              .pages()
              .map((p) => p.url())
              .find((u) => u.startsWith('about:blank#nudge-qa-')),
          )
          .toMatch(/-declined$/);
        await expect(banner).toHaveCount(0);
      },
      { timeout: 30000 },
    );
  } finally {
    await context.close();
  }
});
