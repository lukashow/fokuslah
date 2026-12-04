import { expect, test } from '@playwright/test';
import en from '../../messages/en.json';
import { blockingOwner } from './fixtures/blocking-owner';

// Signed owner, real API/socket/lease and built web UI. The picker returns a synthetic
// canvas track so this test never captures the tester's display on either browser.
test.use({ trace: 'off', screenshot: 'off', video: 'off' });
test('@smoke M4-04 browser-only consent, retained share, keyboard pause and sealed upload path', async ({
  page,
}) => {
  test.skip(
    process.env.M4_04_LIVE_QA !== '1',
    'Requires the isolated P1 browser-enabled test server.',
  );
  test.setTimeout(120000);
  await blockingOwner(page, 'en');
  let uploads = 0;
  page.on('request', (req) => {
    if (new URL(req.url()).pathname.endsWith('/screen-checks') && req.method() === 'POST')
      uploads++;
  });
  await page.addInitScript(() => {
    let attempts = 0;
    Object.defineProperty(navigator.mediaDevices, 'getDisplayMedia', {
      value: async () => {
        attempts++;
        if (attempts === 1) throw new DOMException('Fixture cancelled', 'NotAllowedError');
        if (attempts === 2) throw new DOMException('Fixture unavailable', 'NotReadableError');
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 32;
        canvas.getContext('2d')?.fillRect(0, 0, 32, 32);
        const stream = canvas.captureStream(1);
        const root = document.documentElement;
        root.dataset.picks = String(Number(root.dataset.picks ?? 0) + 1);
        return stream;
      },
    });
  });
  await page.goto('/en/focus');
  await page.getByRole('checkbox', { name: en.screen.setup.select }).click();
  // CR-0023 direct flow: one button records consent, takes the browser-only
  // lease and opens the picker. The first attempt is the cancelled fixture.
  await page.getByRole('button', { name: en.screen.consent.acceptShare }).click();
  await expect(page.getByRole('status').filter({ hasText: en.screen.notShared })).toBeVisible();
  await expect(page.getByRole('alert').filter({ hasText: en.screen.pickerError })).toHaveCount(0);
  const share = page.getByRole('button', { name: en.screen.share, exact: true });
  await share.click();
  await expect(page.getByRole('alert').filter({ hasText: en.screen.pickerError })).toBeVisible();
  await share.click();
  await page.getByRole('button', { name: en.focus.setup.start, exact: true }).click();
  // Live screen monitoring is the sixth HUD widget: open its drawer.
  await page.getByRole('button', { name: en.focus.scene.drawer.screen }).click();
  await expect(page.getByText(en.screen.fallbackUnavailable)).toBeVisible({ timeout: 20000 });
  await page.getByRole('button', { name: en.screen.live.pauseChecks, exact: true }).click();
  await expect(page.getByText(en.screen.live.privacyPaused)).toBeVisible();
  await page.keyboard.press('Alt+Shift+KeyP');
  await expect(
    page.getByRole('button', { name: en.screen.live.pauseChecks, exact: true }),
  ).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-picks', '1');
  expect(uploads).toBe(0);
});
