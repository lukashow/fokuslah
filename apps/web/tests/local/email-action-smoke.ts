import assert from 'node:assert/strict';
import { chromium, firefox } from '@playwright/test';

const web = 'http://localhost:3000';
const emulator = 'http://127.0.0.1:9099';

async function codeFor(email: string, requestType: string): Promise<string> {
  const response = await fetch(emulator + '/emulator/v1/projects/demo-fokuslah/oobCodes');
  assert.equal(response.status, 200);
  const result = (await response.json()) as {
    oobCodes?: { email: string; requestType: string; oobCode: string }[];
  };
  const code = result.oobCodes?.find(
    (entry) => entry.email === email && entry.requestType === requestType,
  )?.oobCode;
  if (!code) throw new Error('No emulator email action was issued');
  return code;
}

async function smoke() {
  for (const [name, type] of [
    ['Chromium', chromium],
    ['Firefox', firefox],
  ] as const) {
    const browser = await type.launch();
    try {
      const context = await browser.newContext({ serviceWorkers: 'block' });
      const unexpected = new Set<string>();
      let exchanges = 0;
      const exchangeStatuses: number[] = [];
      context.on('response', (response) => {
        if (
          new URL(response.url()).pathname === '/api/v1/auth/firebase' &&
          response.request().method() === 'POST'
        )
          exchangeStatuses.push(response.status());
      });
      await context.route('**/*', async (route) => {
        const request = route.request();
        const url = new URL(request.url());
        if (
          url.origin === web &&
          url.pathname === '/api/v1/auth/firebase' &&
          request.method() === 'POST'
        )
          exchanges++;
        if ([web, emulator, 'http://localhost:4000'].includes(url.origin)) return route.fallback();
        unexpected.add(url.origin);
        return route.abort();
      });
      const originTab = await context.newPage();
      const email = 'email-action-' + name.toLowerCase() + '-' + Date.now() + '@example.test';
      await originTab.goto(web + '/en/register');
      await originTab.getByLabel('Email', { exact: true }).fill(email);
      await originTab.getByLabel('Password', { exact: true }).fill('Fixture123!pass');
      await originTab.getByLabel('Display name', { exact: true }).fill('Email Action');
      await originTab.getByRole('checkbox').check();
      await originTab.getByRole('button', { name: 'Create account', exact: true }).click();
      await originTab.getByRole('heading', { name: 'Check your inbox' }).waitFor();

      const linkTab = await context.newPage();
      const code = await codeFor(email, 'VERIFY_EMAIL');
      let headers: Record<string, string>;
      try {
        const response = await linkTab.goto(
          web + '/en/auth/action?mode=verifyEmail&lang=ms&oobCode=' + encodeURIComponent(code),
        );
        headers = response?.headers() ?? {};
      } catch {
        throw new Error('Could not open the verification action');
      }
      assert.equal(headers['referrer-policy'], 'no-referrer');
      assert.match(headers['cache-control'] ?? '', /no-store/);
      await originTab.waitForURL(/\/en\/onboarding$/, { timeout: 30_000 });
      await linkTab.waitForURL(/\/ms\/onboarding$/, { timeout: 30_000 });
      assert.equal(
        exchanges,
        1,
        'Only the original tab should exchange the pending identity; statuses: ' +
          exchangeStatuses.join(','),
      );
      assert.equal(
        await originTab.evaluate(() => sessionStorage.getItem('fokuslah-pending-email')),
        null,
      );

      const reset = await browser.newContext({ serviceWorkers: 'block' });
      await reset.route('**/*', (route) => {
        if (
          [web, emulator, 'http://localhost:4000'].includes(new URL(route.request().url()).origin)
        )
          return route.fallback();
        unexpected.add(new URL(route.request().url()).origin);
        return route.abort();
      });
      const resetCalls: string[] = [];
      reset.on('response', (response) => {
        const url = new URL(response.url());
        if (url.origin === emulator) resetCalls.push(url.pathname + ' ' + response.status());
      });
      const resetTab = await reset.newPage();
      await resetTab.goto(web + '/en/forgot-password');
      await resetTab.getByLabel('Email', { exact: true }).fill(email);
      await resetTab.locator('button[type=submit]').click();
      await resetTab.getByRole('status').waitFor();
      const resetCode = await codeFor(email, 'PASSWORD_RESET');
      try {
        await resetTab.goto(
          web + '/en/auth/action?mode=resetPassword&oobCode=' + encodeURIComponent(resetCode),
        );
      } catch {
        throw new Error('Could not open the password reset action');
      }
      const password = resetTab.locator('input[autocomplete=new-password]');
      await password.fill('FixtureNew123!pass');
      await password.press('Enter');
      try {
        await resetTab
          .getByText('Password updated. Sign in with your new password.', { exact: true })
          .waitFor({ timeout: 12_000 });
      } catch {
        const alerts = await resetTab.getByRole('alert').allTextContents();
        throw new Error(
          name +
            ' password reset did not finish: ' +
            alerts.join('; ') +
            ' / ' +
            resetCalls.join(', '),
        );
      }
      assert.equal(await resetTab.evaluate(() => document.cookie.includes('fk_auth=')), false);
      assert.deepEqual([...unexpected], []);
      console.log(
        name +
          ': new-tab email verification, single broker exchange, immediate cleanup, password reset and request boundary passed.',
      );
    } finally {
      await browser.close();
    }
  }
}

void smoke().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
