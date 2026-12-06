import assert from 'node:assert/strict';
import { chromium, firefox, expect as playwrightExpect, type Page } from '@playwright/test';
import { z } from 'zod';
import { web } from './auth-smoke-origin';

const emulator = process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL ?? 'http://127.0.0.1:9099';
const project = process.env.FIREBASE_AUTH_PROJECT_ID ?? 'demo-fokuslah';
if (
  !/^http:\/\/(?:localhost|127\.0\.0\.1):\d{1,5}$/.test(emulator) ||
  !/^demo-[a-z0-9-]+$/.test(project)
) {
  throw new Error('This smoke test requires a loopback demo Auth Emulator.');
}
const address = 'legacy-admin-linking@example.test';
const password = 'LocalLegacyLink123!';
const expect = playwrightExpect.configure({ timeout: 30_000 });

async function legacyLogin(page: Page) {
  await page.goto(web + '/en/login?legacy=1', { timeout: 90_000 });
  const submit = page.getByRole('button', { name: 'Sign in', exact: true });
  // The theme cookie proves hydration before submitting the form.
  await page.getByRole('button', { name: 'Toggle dark mode' }).click();
  await expect
    .poll(async () => (await page.context().cookies()).some((c) => c.name === 'fk_auth_theme'))
    .toBe(true);
  await page.getByLabel('Email', { exact: true }).fill(address);
  await page.getByLabel('Password', { exact: true }).fill(password);
  const response = page.waitForResponse(
    (res) =>
      new URL(res.url()).pathname === '/api/v1/auth/login' && res.request().method() === 'POST',
    { timeout: 30_000 },
  );
  await submit.click();
  const result = await response;
  assert.equal(result.status(), 200, 'legacy sign-in');
  return z
    .object({ user: z.object({ id: z.uuid(), role: z.literal('ADMIN') }) })
    .parse(await result.json()).user;
}

async function emulatorAccount(page: Page, provider: string) {
  await page.waitForURL((url) => url.origin === emulator);
  const existing = page.getByText(address, { exact: true });
  if (await existing.isVisible()) {
    await existing.click();
    return;
  }
  const add = page.getByRole('button', { name: /Add new account/i });
  await add.click();
  await page.locator('#email-input').fill(address);
  await page.locator('#display-name-input').fill('Local Linking Admin');
  await page
    .getByRole('button', { name: new RegExp(`Sign in with ${provider}\\.com`, 'i') })
    .click();
}

async function main() {
  // Use a required argument so a launcher filtering environment variables cannot silently switch engines.
  const [requested, method = 'github', ...extraArgs] = process.argv.slice(2);
  if (
    extraArgs.length ||
    (requested !== 'chromium' && requested !== 'firefox' && requested !== 'chrome') ||
    (method !== 'google' && method !== 'github')
  ) {
    throw new Error(
      'Specify chromium, chrome, or firefox, optionally followed by google or github.',
    );
  }
  const ready = await fetch(emulator + `/emulator/v1/projects/${project}/oobCodes`);
  if (!ready.ok) throw new Error('Local demo emulator is not ready.');
  const engine = requested === 'firefox' ? firefox : chromium;
  const provider = method === 'google' ? 'Google' : 'GitHub';
  const browser = await engine.launch(
    requested === 'chrome'
      ? { channel: 'chrome', args: ['--test-third-party-cookie-phaseout'] }
      : {},
  );
  let phase = 'browser identity';
  const diagnostics: string[] = [];
  try {
    const actual = browser.browserType().name();
    console.log(`CR-0033 browser: requested=${requested}, running=${actual} ${browser.version()}`);
    assert.equal(
      actual,
      requested === 'chrome' ? 'chromium' : requested,
      'Playwright browser must match the requested engine',
    );
    const context = await browser.newContext({ serviceWorkers: 'block' });
    const page = await context.newPage();
    const userAgent = await page.evaluate(() => navigator.userAgent);
    assert.match(
      userAgent,
      requested === 'firefox' ? /\bFirefox\/\d/ : /\b(?:HeadlessChrome|Chrome|Chromium)\/\d/,
      'The running page must identify itself as the requested browser',
    );
    phase = 'legacy sign-in';
    context.on('response', async (response) => {
      const endpoint = new URL(response.url()).pathname.split('/').at(-1);
      if (endpoint && ['start', 'complete', 'accounts:signInWithIdp'].includes(endpoint)) {
        diagnostics.push(endpoint + '=' + response.status());
        if (response.status() >= 400 && (endpoint === 'start' || endpoint === 'complete')) {
          const parsed = z
            .object({ error: z.object({ code: z.string().regex(/^[A-Z_]+$/) }) })
            .safeParse(await response.json().catch(() => undefined));
          if (parsed.success) diagnostics.push(parsed.data.error.code);
        }
      }
    });
    page.on('console', (message) => {
      if (message.type() !== 'error') return;
      const code = /auth\/[a-z-]+/.exec(message.text())?.[0];
      if (code) diagnostics.push(code);
    });
    const owner = await legacyLogin(page);

    phase = 'first-party sign-in methods handoff';
    await page.waitForURL(/\/en\/(dashboard|onboarding)$/, { timeout: 60_000 });
    await page.goto(web + '/en/settings/account', { timeout: 90_000 });
    const settingsLink = page.getByRole('link', { name: `Connect ${provider}` });
    await expect(settingsLink).toHaveAttribute(
      'href',
      new RegExp(`/en/login\\?link=1&method=${method}(?:%2E|\\.)com$`),
      { timeout: 60_000 },
    );
    phase = 'open linking page from settings';
    const linkOpened = context.waitForEvent('page', { timeout: 30_000 });
    await settingsLink.click();
    const linkPage = await linkOpened;
    const closed = linkPage.waitForEvent('close', { timeout: 90_000 });
    phase = 'fresh password proof goes directly to the provider';
    await emulatorAccount(linkPage, provider);
    phase = 'return to Account and show connected method';
    await closed;
    const linkedMethod = page
      .getByRole('region', { name: 'Sign-in methods' })
      .getByRole('listitem')
      .filter({ hasText: provider });
    await expect(linkedMethod.getByText('Connected', { exact: true })).toBeVisible();
    phase = 'original legacy password still works after link';
    const legacy = await browser.newContext({ serviceWorkers: 'block' });
    assert.deepEqual(
      await legacyLogin(await legacy.newPage()),
      owner,
      'legacy login keeps its original ADMIN ID after linking',
    );

    phase = `returning ${provider} sign-in`;
    const fresh = await browser.newContext({ serviceWorkers: 'block' });
    const incoming = await fresh.newPage();
    await incoming.goto(web + '/en/login');
    const login = incoming.getByRole('button', { name: `Continue with ${provider}`, exact: true });
    // Confirm React has hydrated before opening the provider redirect.
    await incoming.getByRole('button', { name: 'Toggle dark mode' }).click();
    await expect
      .poll(async () => (await fresh.cookies()).some((c) => c.name === 'fk_auth_theme'))
      .toBe(true);
    await login.click();
    await incoming.waitForURL((url) => url.origin === emulator);
    const linkedLogin = incoming.waitForResponse(
      (res) =>
        new URL(res.url()).pathname === '/api/v1/auth/firebase' &&
        res.request().method() === 'POST',
      { timeout: 30_000 },
    );
    await incoming.getByText(address, { exact: true }).click();
    const result = await linkedLogin;
    assert.equal(result.status(), 200, 'returning broker sign-in');
    const linked: unknown = await result.json();
    const signedIn = z
      .object({ user: z.object({ id: z.uuid(), role: z.literal('ADMIN') }) })
      .parse(linked);
    assert.deepEqual(signedIn.user, owner);
    await incoming.waitForURL(/\/en\/dashboard$/, { timeout: 30_000 });
    console.log(
      `${actual}: original admin password and linked ${provider} both opened the same ADMIN account.`,
    );
  } catch (error) {
    if (error instanceof Error) diagnostics.push(error.name);
    const route = browser.contexts()[0]?.pages()[0]?.url();
    if (route) {
      const url = new URL(route);
      if (url.origin === web) diagnostics.push(url.pathname);
    }
    throw new Error(
      'Local admin linking smoke failed in ' +
        requested +
        ' at: ' +
        phase +
        ' (' +
        diagnostics.join(', ') +
        ')',
    );
  } finally {
    await browser.close();
  }
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Local admin linking smoke failed.');
  process.exitCode = 1;
});
