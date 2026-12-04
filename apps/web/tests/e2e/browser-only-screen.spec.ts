import { expect, test } from '@playwright/test';
import en from '../../messages/en.json';
import { blockingOwner } from './fixtures/blocking-owner';

// Signed owner, real API/socket/lease and built web UI. The picker returns a synthetic
// canvas track so this test never captures the tester's display on either browser.
test.use({ trace: 'off', screenshot: 'off', video: 'off' });
test('@smoke M4-05 direct SCREEN gets a verdict and Privacy Pause retains the same share', async ({
  page,
}) => {
  test.skip(
    process.env.M4_04_LIVE_QA !== '1',
    'Requires the isolated P1 browser-enabled test server.',
  );
  test.setTimeout(120000);
  const owner = await blockingOwner(page, 'en');
  await owner.setScreenHeartbeat(30);
  let releasePreferences = () => {};
  const initialPreferences = new Promise<void>((resolve) => {
    releasePreferences = resolve;
  });
  await page.route('**/api/v1/users/me/preferences', async (route) => {
    if (route.request().method() === 'GET') await initialPreferences;
    await route.continue();
  });
  let quotaReady = false;
  await page.route('**/api/v1/screen-monitoring/status', (route) =>
    quotaReady
      ? route.continue()
      : route.fulfill({
          status: 503,
          json: { error: { code: 'INTERNAL_ERROR', message: 'Local test fixture' } },
        }),
  );
  const screenEvents: string[] = [];
  page.on('websocket', (socket) => {
    socket.on('framesent', ({ payload }) => {
      const event = typeof payload === 'string' && /^42\d*\["(screen:[a-z-]+)"/.exec(payload);
      if (event) screenEvents.push(event[1]);
    });
  });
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
        const refresh = setInterval(() => {
          if (stream.getVideoTracks().every((track) => track.readyState === 'ended')) {
            clearInterval(refresh);
            return;
          }
          canvas.getContext('2d')?.fillRect(0, 0, 32, 32);
        }, 250);
        const root = document.documentElement;
        root.dataset.picks = String(Number(root.dataset.picks ?? 0) + 1);
        return stream;
      },
    });
  });
  await page.goto('/en/focus');
  const name = page.getByRole('textbox', { name: en.focus.setup.name });
  await name.fill('Edited study name');
  releasePreferences();
  const selected = page.getByRole('checkbox', { name: en.screen.setup.select });
  const accept = page.getByRole('button', { name: en.screen.consent.acceptShare });
  await selected.click();
  await expect(page.getByText(en.screen.fallbackDisclosure, { exact: true })).toBeVisible();
  // CR-0023 direct flow: one button records consent, takes the browser-only
  // lease and opens the picker. The first attempt is the cancelled fixture.
  await accept.click();
  await expect(page.getByRole('status').filter({ hasText: en.screen.notShared })).toBeVisible();
  await expect(page.getByRole('alert').filter({ hasText: en.screen.pickerError })).toHaveCount(0);
  await expect(selected).not.toBeChecked();
  await selected.click();
  await accept.click();
  await expect(page.getByRole('alert').filter({ hasText: en.screen.pickerError })).toBeVisible();
  await selected.click();
  await accept.click();
  await expect(selected).toBeChecked();
  expect(uploads).toBe(0);
  const verdict = () =>
    page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname.endsWith('/screen-checks') &&
        response.request().method() === 'POST' &&
        response.status() === 201,
      { timeout: 30_000 },
    );
  const baseline = verdict();
  const started = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname.endsWith('/focus-sessions') &&
      response.request().method() === 'POST' &&
      response.status() === 201,
  );
  await expect(name).toHaveValue('Edited study name');
  await page.getByRole('button', { name: en.focus.setup.start, exact: true }).click();
  expect(await (await started).json()).toMatchObject({
    name: 'Edited study name',
    monitoringConfig: { screenHeartbeatSeconds: 30 },
  });
  await expect(page.getByRole('button', { name: en.focus.scene.drawer.screen })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  const hud = page.getByRole('region', { name: en.screen.live.title });
  await expect(hud.getByText(en.screen.live.QUOTA_UNAVAILABLE)).toBeVisible();
  await expect(hud.getByText(en.screen.live.QUOTA_EXHAUSTED)).toHaveCount(0);
  expect(uploads).toBe(0);
  quotaReady = true;
  await hud.getByRole('button', { name: en.screen.retry }).click();
  expect((await (await baseline).json()).relevance).toBe('RELEVANT');
  const pause = hud.getByRole('button', { name: en.screen.live.pauseChecks, exact: true });
  await expect(pause).toBeVisible();
  await pause.focus();
  await page.keyboard.press('Space');
  await expect(hud.getByRole('button', { name: en.screen.live.resumeChecks })).toBeFocused();
  await expect(page.getByText(en.screen.live.privacyPaused)).toBeVisible();
  const pausedUploads = uploads;
  // Longer than the normal dispatch floor: a paused generation dispatches nothing.
  await page.waitForTimeout(5500);
  expect(uploads).toBe(pausedUploads);
  const resumed = verdict();
  await page.keyboard.press('Alt+Shift+KeyP');
  await expect(
    page.getByRole('button', { name: en.screen.live.pauseChecks, exact: true }),
  ).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-picks', '1');
  expect((await (await resumed).json()).relevance).toBe('RELEVANT');
  await page.getByTestId('session-stop').click();
  await page.getByRole('button', { name: en.focus.session.stopConfirm }).click();
  await expect(page).toHaveURL(/\/summary$/);
  await expect.poll(() => screenEvents).toContain('screen:release');
  for (const event of ['screen:pair', 'screen:sample', 'screen:refresh', 'screen:share'])
    expect(screenEvents).not.toContain(event);
});
