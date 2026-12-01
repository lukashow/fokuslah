import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { landings } from './locales';

for (const { locale, heading } of landings) {
  test(`@smoke M0-07: ${locale} landing renders its localized and accessible shell`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.name));
    await page.goto('/' + locale);
    await expect(page).toHaveTitle(/Fokuslah!/);
    await expect(page.locator('html')).toHaveAttribute('lang', locale);
    await expect(
      page.getByRole('main').getByRole('heading', { name: heading, level: 1 }),
    ).toBeVisible();
    const scan = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(
      scan.violations.filter(({ impact }) => impact === 'serious' || impact === 'critical'),
    ).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test('public root negotiates a locale and language links navigate without a session', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/en\/?$/);
  await page.keyboard.press('Tab');
  await expect(page.locator('a[href="#main-content"]')).toBeFocused();
  // The language switcher is a dropdown; open it before choosing a locale.
  await page.getByRole('button', { name: /language/i }).click();
  await page.locator('a[hreflang="ms"]').click();
  await expect(page.getByRole('heading', { name: landings[1].heading })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ms');
});

test('the production proxy supplies a fresh nonce used by the rendered scripts', async ({
  page,
}) => {
  const seen = new Set<string>();
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await page.goto('/en');
    const csp = await response?.headerValue('content-security-policy');
    const scripts = csp
      ?.split(';')
      .find((directive) => directive.trimStart().startsWith('script-src '));
    expect(scripts).toContain("'strict-dynamic'");
    expect(scripts).not.toContain("'unsafe-inline'");
    expect(scripts).not.toContain("'unsafe-eval'");
    const nonce = /'nonce-([^']+)'/.exec(scripts ?? '')?.[1];
    expect(nonce).toBeTruthy();
    const applied = await page
      .locator('script:not([src])')
      .evaluateAll((tags) =>
        tags
          .filter(
            (tag): tag is HTMLScriptElement =>
              tag instanceof HTMLScriptElement && (!tag.type || tag.type === 'text/javascript'),
          )
          .map((tag) => tag.nonce),
      );
    expect(applied.length).toBeGreaterThan(0);
    for (const value of applied) expect(value).toBe(nonce);
    seen.add(nonce ?? '');
  }
  expect(seen.size).toBe(2);
});

test('signed-out private navigation redirects to the same-locale login without granting access', async ({
  request,
  baseURL,
}) => {
  const response = await request.get('/ms/dashboard?tab=week', { maxRedirects: 0 });
  expect(response.status()).toBe(307);
  const location = new URL(response.headers().location, baseURL);
  expect(location.origin).toBe(new URL(baseURL ?? '').origin);
  expect(location.pathname).toBe('/ms/login');
  expect(location.searchParams.get('next')).toBe('/ms/dashboard?tab=week');
});
