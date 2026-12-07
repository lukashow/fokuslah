import { signInFixtureOwner, fixturePassword } from './fixtures/password-owner';
import { expect, test, type Page } from '@playwright/test';

import { verifyBlockingDisabled } from './fixtures/blocking-disabled';
import { enabled as browserEnabled } from './fixtures/blocking-network';

function uniqueEmail(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;
}

/** Seed an existing password owner, then sign in through the real API. */
async function seedAndSignIn(page: Page): Promise<string> {
  const email = uniqueEmail('m1-03-web');
  await signInFixtureOwner(page, email, 'M1-03 Web');
  return email;
}

async function login(page: Page, email: string, locale = 'en'): Promise<void> {
  await page.goto(`/${locale}/login`);
  await page.getByLabel(/Email/i).fill(email);
  await page.getByRole('button', { name: 'Use an existing password' }).click();
  await page.getByLabel('Password', { exact: true }).fill(fixturePassword);
  await page.getByRole('button', { name: /^sign in$/i }).click();
}

test('CR-0052: onboarding resumes at blocking and saves only chosen websites', async ({ page }) => {
  await seedAndSignIn(page);

  await expect(page.getByRole('heading', { name: /Welcome to Fokuslah!/ })).toBeVisible();

  await page.getByRole('button', { name: 'Student' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();

  await expect(page.getByLabel(/Daily focus target in minutes/i)).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();

  await expect(
    page.getByRole('heading', { name: /When does focus come naturally/i }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();

  await expect(
    page.getByRole('heading', { name: /Get ready with all your devices/i }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Continue' })).toBeDisabled();
  await page.getByRole('button', { name: 'Skip for now' }).click();

  await expect(page.getByText('I want to block…', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText('I want to block…', { exact: true })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'During my focus session' })).toBeChecked();
  const steam = page.getByRole('checkbox', { name: 'steampowered.com', exact: true });
  await expect(steam).toBeVisible();
  await expect(steam).not.toBeChecked();
  await steam.check();
  const [saved] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url().endsWith('/api/v1/distraction-targets') &&
        response.request().method() === 'POST',
    ),
    page.getByRole('button', { name: 'Continue' }).click(),
  ]);
  expect(saved.status()).toBe(201);
  expect(await saved.json()).toMatchObject({ value: 'steampowered.com', blockInFocusMode: true });
  await expect(page.getByRole('heading', { name: 'Privacy review' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Privacy review' })).toBeVisible();
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Complete setup' }).click();

  await page.getByRole('button', { name: 'Jump straight to home' }).click();
  await expect(page).toHaveURL(/\/en\/dashboard/, { timeout: 15_000 });
});

test.use({ trace: 'off' }); // Real login, refresh cookies and mailbox links are never traced here.
test(
  'M1-03: signing out ends the session and logging in resumes onboarding' +
    (browserEnabled ? '' : '; M7-05 default off'),
  async ({ page, baseURL }) => {
    const email = await seedAndSignIn(page);
    await expect(page.getByRole('heading', { name: /Welcome to Fokuslah!/ })).toBeVisible();

    await page.getByRole('button', { name: 'Student' }).click();
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByLabel(/Daily focus target in minutes/i)).toBeVisible();

    // The focused wizard has no global header. Sign out from the app shell.
    await page.goto('/en/settings/preferences');
    await expect(page.getByRole('combobox', { name: 'Theme', exact: true })).toBeVisible();
    const [logoutResponse] = await Promise.all([
      page.waitForResponse(
        (response) =>
          new URL(response.url()).pathname === '/api/v1/auth/logout' &&
          response.request().method() === 'POST',
      ),
      page.getByRole('button', { name: /sign ?out/i }).click(),
    ]);
    expect(logoutResponse.status()).toBe(204);
    await expect(page).toHaveURL(/\/en\/login/);

    let loginResult: { status: number; accessToken?: string } | undefined;
    if (!browserEnabled) {
      // Read the real API response before allowing the browser to transition away.
      await page.route(
        '**/api/v1/auth/login',
        async (route) => {
          const response = await route.fetch();
          loginResult = { status: response.status() };
          if (response.ok()) {
            const { accessToken } = (await response.json()) as { accessToken: string };
            loginResult.accessToken = accessToken;
          }
          await route.fulfill({ response });
        },
        { times: 1 },
      );
    }
    await login(page, email);
    await expect(page).toHaveURL(/\/en\/onboarding/);
    await expect(page.getByLabel(/Daily focus target in minutes/i)).toBeVisible();
    if (!browserEnabled) {
      await test.step('M7-05 default off: hidden route, no blocking traffic, authenticated API disabled', async () => {
        expect(loginResult?.status).toBe(200);
        const accessToken = loginResult?.accessToken;
        if (!accessToken) throw new Error('Login did not issue an access token');
        await verifyBlockingDisabled(page, baseURL ?? '', accessToken);
      });
    }
  },
);

test('M1-03: the language preference changes the route and survives a reload', async ({ page }) => {
  await seedAndSignIn(page);
  await page.goto('/en/settings/preferences');
  await page.getByRole('combobox', { name: 'Language', exact: true }).click();
  await page.getByRole('option', { name: 'Bahasa Melayu', exact: true }).click();
  await expect(page).toHaveURL(/\/ms\/settings\/preferences/);
  await expect(page.getByRole('heading', { name: 'Keutamaan' })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Keutamaan' })).toBeVisible();
});

test('AC-USR-09: a preference change reaches another open tab within two seconds', async ({
  page,
  context,
}) => {
  await seedAndSignIn(page);

  const settings = context.pages()[0] ?? page;
  await settings.goto('/en/settings/preferences');
  await expect(settings.getByRole('combobox', { name: 'Theme', exact: true })).toHaveText('System');

  const other = await context.newPage();
  await other.goto('/en/settings/preferences');
  await expect(other.getByRole('combobox', { name: 'Theme', exact: true })).toHaveText('System');

  await settings.getByRole('combobox', { name: 'Theme', exact: true }).click();
  await settings.getByRole('option', { name: 'Dark', exact: true }).click();
  await expect(other.getByRole('combobox', { name: 'Theme', exact: true })).toHaveText('Dark', {
    timeout: 2000,
  });
});
