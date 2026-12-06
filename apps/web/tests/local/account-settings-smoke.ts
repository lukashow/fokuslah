import assert from 'node:assert/strict';
import {
  chromium,
  expect as playwrightExpect,
  firefox,
  type BrowserContext,
} from '@playwright/test';
import { web } from './auth-smoke-origin';

const expect = playwrightExpect.configure({ timeout: 20_000 });
const email = 'legacy-admin-linking@example.test';
const password = 'LocalLegacyLink123!';

async function signIn(context: BrowserContext) {
  const page = await context.newPage();
  await page.goto(web + '/en/login?legacy=1', { timeout: 90_000 });
  // With the broker off, the theme control still proves that the form has hydrated.
  const theme = page.getByRole('button', { name: 'Toggle dark mode' });
  const isDark = () => page.locator('html').evaluate((root) => root.classList.contains('dark'));
  await expect
    .poll(
      async () => {
        const wasDark = await isDark();
        await theme.click();
        try {
          await expect.poll(isDark, { timeout: 1000 }).toBe(!wasDark);
        } catch {
          return false;
        }
        await theme.click();
        await expect.poll(isDark).toBe(wasDark);
        return true;
      },
      { timeout: 15_000 },
    )
    .toBe(true);
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  const login = page.waitForResponse(
    (res) =>
      new URL(res.url()).pathname === '/api/v1/auth/login' && res.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  assert.equal((await login).status(), 200);
  await page.waitForURL(/\/en\/dashboard$/, { timeout: 60_000 });
  return page;
}

async function main() {
  const [requested, ...extra] = process.argv.slice(2);
  if (extra.length || (requested !== 'chromium' && requested !== 'firefox')) {
    throw new Error('Specify exactly one browser argument: chromium or firefox.');
  }
  const browser = await (requested === 'firefox' ? firefox : chromium).launch();
  expect(browser.browserType().name()).toBe(requested);
  console.log(`CR-0035 browser: ${browser.browserType().name()} ${browser.version()}`);
  try {
    const context = await browser.newContext({
      serviceWorkers: 'block',
      viewport: { width: 390, height: 844 },
      colorScheme: 'dark',
    });
    const page = await signIn(context);
    const external = new Set<string>();
    context.on('request', (request) => {
      const url = new URL(request.url());
      if (['http:', 'https:'].includes(url.protocol) && url.origin !== web) {
        // The local app's first-party realtime origin is part of the stack.
        if (url.origin !== 'http://localhost:4000') external.add(url.origin);
      }
    });
    await page.goto(web + '/en/settings/privacy');
    await expect(page).toHaveURL(web + '/en/settings/account#privacy-and-data');
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);
    await expect(page.getByRole('heading', { name: 'Privacy & data', exact: true })).toBeVisible();
    await expect(page.getByTestId('privacy-export')).toBeVisible();
    await expect(page.getByTestId('privacy-deletion').getByLabel('Password')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Account', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Sign-in methods', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: /Connect (Google|GitHub)/ })).toHaveCount(0);
    await expect(
      page.getByText('Connecting sign-in methods is not available right now.', { exact: false }),
    ).toBeVisible();
    const joined = page.locator('time');
    await expect(joined).toHaveAttribute('datetime', /^\d{4}-\d{2}-\d{2}T/);
    const createdAt = await joined.getAttribute('datetime');
    await expect(page.getByLabel('Pronouns', { exact: true })).toHaveCount(0);
    const status = page.getByRole('combobox', { name: 'Status', exact: true });
    await expect(status).toContainText('No status');
    await status.click();
    await expect(
      page
        .getByRole('option', { name: 'Online', exact: true })
        .locator('[aria-hidden="true"]')
        .first(),
    ).toBeVisible();
    await page.getByRole('option', { name: 'Custom status', exact: true }).click();
    await page.getByLabel('Custom status').fill('Writing notes');
    await page.getByRole('button', { name: 'Save profile' }).click();
    await expect(page.getByText('Profile saved.', { exact: true })).toBeVisible();
    await page.reload();
    await expect(status).toContainText('Custom status');
    await expect(page.getByTitle('Writing notes')).toBeVisible();
    await expect(page.getByLabel('Custom status')).toHaveValue('Writing notes');
    await expect(joined).toHaveAttribute('datetime', createdAt ?? 'missing-creation-date');

    const image = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 48;
      canvas.height = 80;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Missing test canvas');
      ctx.fillStyle = '#ff4400';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      return canvas.toDataURL().split(',')[1] ?? '';
    });
    const choose = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Change photo', exact: true }).click();
    await (
      await choose
    ).setFiles({
      name: 'avatar.png',
      mimeType: 'image/png',
      buffer: Buffer.from(image, 'base64'),
    });
    await expect(page.getByRole('img', { name: 'Your profile photo' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('img', { name: 'Your profile photo' })).toBeVisible();
    await page.getByRole('button', { name: 'Remove photo' }).click();
    await expect(page.getByRole('img', { name: 'Your profile photo' })).toHaveCount(0);

    await status.click();
    await page.getByRole('option', { name: 'No status', exact: true }).click();
    await page.getByRole('button', { name: 'Save profile' }).click();
    await expect(page.getByText('Profile saved.', { exact: true })).toBeVisible();
    await page.reload();
    await expect(status).toContainText('No status');
    await expect(page.getByTitle('Writing notes')).toHaveCount(0);
    for (const [locale, title] of [
      ['ms', 'Akaun'],
      ['zh-CN', '账号'],
    ] as const) {
      await page.goto(`${web}/${locale}/settings/privacy`);
      await expect(page).toHaveURL(`${web}/${locale}/settings/account#privacy-and-data`);
      await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
    }
    const wide = await browser.newContext({
      serviceWorkers: 'block',
      viewport: { width: 1280, height: 900 },
      colorScheme: 'light',
    });
    const light = await signIn(wide);
    await light.goto(web + '/en/settings/account');
    await expect(light.locator('html')).not.toHaveClass(/\bdark\b/);
    await expect(light.getByRole('heading', { name: 'Account', exact: true })).toBeVisible();
    await expect(light.getByTestId('privacy-export')).toBeVisible();
    assert.deepEqual([...external], []);
    console.log(
      'CR-0035: flags-off status, photo upload/removal, localized privacy URLs and request isolation passed.',
    );
  } finally {
    await browser.close();
  }
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Account settings smoke failed.');
  process.exitCode = 1;
});
