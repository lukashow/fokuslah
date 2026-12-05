import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chromium, type Locator } from '@playwright/test';
import { web } from './auth-smoke-origin';

const emulator = 'http://127.0.0.1:9099';
const bootstrapPaths = ['/js/api.js', '/_/scs/abc-static/_/js/'];

function assertLoopbackListeners(): void {
  const windows = process.platform === 'win32';
  const mac = process.platform === 'darwin';
  const output = windows
    ? execFileSync('netstat', ['-ano'], { encoding: 'utf8' })
    : mac
      ? execFileSync('lsof', ['-nP', '-iTCP', '-sTCP:LISTEN', '-Fn'], { encoding: 'utf8' })
      : execFileSync('ss', ['-H', '-ltn'], { encoding: 'utf8' });
  const listeners = output
    .split(/\r?\n/)
    .map((line) => line.trim().split(/\s+/))
    .flatMap((parts) => {
      if (windows) return parts[0] === 'TCP' && parts[3] === 'LISTENING' ? [parts[1]] : [];
      if (mac) return parts[0]?.startsWith('n') ? [parts[0].slice(1)] : [];
      return parts[0] === 'LISTEN' ? [parts[3]] : [];
    });
  for (const port of [3000, 4000]) {
    const onPort = listeners.filter((local) => local?.endsWith(':' + port));
    assert.ok(onPort.length > 0, 'No TCP listener on port ' + port);
    assert.ok(
      onPort.every((local) => local === '127.0.0.1:' + port),
      'Non-loopback listener: ' + onPort.join(', '),
    );
  }
}

async function contrast(control: Locator, surfaceSelector: string): Promise<number[]> {
  const [fill, text, backdrop] = await control.evaluate((element, selector) => {
    const surface = element.closest(selector);
    if (!surface || !document.documentElement.classList.contains('dark'))
      throw new Error('Expected a control on the specified dark-mode surface');
    const context = document.createElement('canvas').getContext('2d');
    if (!context) throw new Error('Canvas unavailable');
    const styles = getComputedStyle(element);
    const colors = [
      styles.backgroundColor,
      styles.color,
      getComputedStyle(surface).backgroundColor,
    ];
    const pixels: number[][] = [];
    for (const color of colors) {
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      const rgba = Array.from(context.getImageData(0, 0, 1, 1).data);
      if (rgba[3] !== 255) throw new Error('Expected an opaque color, got ' + color);
      pixels.push(rgba);
    }
    return pixels;
  }, surfaceSelector);
  const linear = (n: number) =>
    n / 255 <= 0.04045 ? n / 255 / 12.92 : ((n / 255 + 0.055) / 1.055) ** 2.4;
  const luminance = ([r, g, b]: number[]) =>
    0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
  const ratio = (a: number[], b: number[]) => {
    const l1 = luminance(a);
    const l2 = luminance(b);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  };
  return [ratio(fill, backdrop), ratio(fill, text)];
}

async function run(): Promise<void> {
  assertLoopbackListeners();
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ colorScheme: 'dark', serviceWorkers: 'block' });
    const unexpected = new Set<string>();
    const upstreamAssets = new Set<string>();
    await context.route('**/*', async (route) => {
      const request = route.request();
      const target = new URL(request.url());
      if ([web, emulator, 'http://localhost:4000'].includes(target.origin)) return route.fallback();
      const frame = new URL(request.frame().url());
      const fromApp = frame.origin === web;
      const onAuth = /^\/(en|ms|zh-CN)\/(login|register|forgot-password|verify-email)\/?$/.test(
        frame.pathname,
      );
      if (
        ((fromApp && onAuth) ||
          (frame.origin === emulator && frame.pathname.startsWith('/emulator/auth/'))) &&
        request.resourceType() === 'script' &&
        target.origin === 'https://apis.google.com' &&
        bootstrapPaths.some((path) =>
          path.endsWith('/') ? target.pathname.startsWith(path) : target.pathname === path,
        )
      )
        return route.continue();
      if (
        frame.origin === emulator &&
        ['https://unpkg.com', 'https://fonts.googleapis.com'].includes(target.origin)
      )
        upstreamAssets.add(target.origin);
      else unexpected.add(frame.origin + ' → ' + target.origin + target.pathname);
      // Unexpected requests are always recorded and fail the final assertion.
      await route.abort();
    });
    const page = await context.newPage();
    await page.goto(web + '/en/login');
    const login = page.getByRole('button', { name: 'Sign in', exact: true });
    await login.waitFor();
    await page.waitForFunction(() => document.documentElement.classList.contains('dark'));
    const loginRatios = await contrast(login, '.bg-mist');

    await page.goto(web + '/en/register');
    assert.equal(await page.getByRole('checkbox').count(), 0);
    await page.getByRole('button', { name: 'Continue with Google', exact: true }).click();
    await page.waitForURL((url) => url.origin === emulator);
    await page.getByRole('button', { name: /Add new account/ }).click();
    await page.locator('#email-input').fill('auth-smoke-' + Date.now() + '@example.test');
    await page.locator('#display-name-input').fill('Auth Smoke');
    await page.getByRole('button', { name: /Sign in with Google.com/i }).click();
    try {
      await page
        .getByRole('heading', { name: 'Finish account setup' })
        .waitFor({ timeout: 20_000 });
      assert.ok(!(await context.cookies()).some((cookie) => cookie.name === 'fk_auth'));
      await page.getByLabel('Display name').fill('Auth Smoke');
      await page.getByRole('checkbox').check();
      await page.getByRole('button', { name: 'Create account', exact: true }).click();
      await page.waitForURL(/\/en\/onboarding$/, { timeout: 20000 });
    } catch {
      const alerts = await page.getByRole('alert').allTextContents();
      throw new Error(
        'Google emulator signup did not finish; alerts=' +
          alerts.join('; ') +
          '; unexpected requests=' +
          [...unexpected].join(', '),
      );
    }

    await context.route('**/api/v1/focus-sessions?*', (route) => {
      if (route.request().method() !== 'GET') return route.fallback();
      return route.fulfill({
        json: {
          items: [
            {
              id: 'fixture-completed-session',
              status: 'COMPLETED',
              name: 'Contrast test session',
              startedAt: new Date().toISOString(),
              focusSeconds: 600,
              productiveSeconds: 600,
              violationCount: 0,
            },
          ],
          page: 1,
          limit: 10,
          total: 1,
        },
      });
    });
    await page.goto(web + '/en/dashboard');
    const summary = page
      .locator('.bg-peach a[href$="/fixture-completed-session/summary"]')
      .filter({ hasText: /^Open the summary$/ });
    await summary.waitFor();
    const dashboardRatios = await contrast(summary, '.bg-peach');
    assert.deepEqual([...unexpected], [], 'Unexpected app-document or unrecognized requests');
    for (const [name, values] of [
      ['Login', loginRatios],
      ['Dashboard peach card', dashboardRatios],
    ] as const) {
      assert.ok(
        values.every((ratio) => ratio >= 4.5),
        name + ': ' + values.join(', '),
      );
      console.log(
        name + ' fill-to-surface / text-to-fill: ' + values.map((r) => r.toFixed(2)).join(' / '),
      );
    }
    console.log(
      'Loopback listeners and real Google emulator signup passed. Unexpected requests: 0.',
    );
    console.log(
      'Separately recorded upstream picker-only assets: ' + [...upstreamAssets].join(', '),
    );
  } finally {
    await browser.close();
  }
}

void run().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
