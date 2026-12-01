import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import en from '../../messages/en.json';
import ms from '../../messages/ms.json';
import zh from '../../messages/zh-CN.json';

const dates = { createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' };
const preset = {
  id: '10000000-0000-4000-8000-000000000001',
  key: 'video-streaming',
  nameKey: 'presets.video-streaming',
  kind: 'DISTRACTION_SITES',
  items: ['youtube.com'],
  category: 'VIDEO_STREAMING',
  isActive: true,
  sortOrder: 0,
  ...dates,
};
const asset = {
  id: '20000000-0000-4000-8000-000000000001',
  title: 'Ocean',
  kind: 'BACKGROUND_VIDEO',
  source: 'YOUTUBE',
  url: 'dQw4w9WgXcQ',
  license: 'CC0',
  attribution: null,
  isActive: true,
  sortOrder: 0,
  ...dates,
};
async function catalogApi(page: Page, baseURL: string, role: 'USER' | 'ADMIN' = 'ADMIN') {
  // UI-only fixtures; the API e2e suite separately verifies ownership, RBAC, transactions and normalization.
  const user = { id: '30000000-0000-4000-8000-000000000001', displayName: 'Catalog tester', role };
  const writes: { method: string; path: string; body: Record<string, unknown> }[] = [];
  const adminReads: string[] = [];
  const targets: Record<string, unknown>[] = [];
  const presets: Record<string, unknown>[] = [{ ...preset }];
  const media = { ...asset };
  await page.context().addCookies([{ name: 'fk_auth', value: '1', url: baseURL }]);
  await page.route('**/api/v1/**', async (route) => {
    const path = new URL(route.request().url()).pathname.slice('/api/v1'.length);
    const method = route.request().method(),
      body = route.request().postDataJSON() as Record<string, unknown> | null;
    const send = (json: unknown, status = 200) => route.fulfill({ json, status });
    if (path === '/auth/refresh')
      return send({
        accessToken: 'test-session',
        accessTokenExpiresAt: '2099-01-01T00:00:00.000Z',
        user,
      });
    if (path === '/users/me') return send(user);
    if (path.startsWith('/admin/') && method === 'GET') adminReads.push(path);
    if (method !== 'GET') writes.push({ method, path, body: body ?? {} });
    if (path === '/distraction-targets' && method === 'GET') return send(targets);
    if (path === '/distraction-targets' && method === 'POST') {
      const target = {
        id: '40000000-0000-4000-8000-000000000001',
        ...dates,
        presetId: null,
        blockInFocusMode: false,
        blockUntilDailyGoal: false,
        ...body,
      };
      targets.push(target);
      return send(target, 201);
    }
    if (
      path === '/distraction-targets/from-preset' &&
      method === 'POST' &&
      body?.presetId === preset.id
    ) {
      const copied = {
        id: '40000000-0000-4000-8000-000000000002',
        ...dates,
        presetId: preset.id,
        type: 'DOMAIN',
        value: 'youtube.com',
        category: 'VIDEO_STREAMING',
        blockInFocusMode: false,
        blockUntilDailyGoal: false,
      };
      targets.push(copied);
      return send([copied], 201);
    }
    if (path.startsWith('/distraction-targets/') && method === 'PATCH') {
      const target = targets.find((row) => row.id === path.split('/').at(-1));
      if (!target) return route.fulfill({ status: 404 });
      Object.assign(target, body);
      return send(target);
    }
    if (path.startsWith('/distraction-targets/') && method === 'DELETE') {
      const index = targets.findIndex((row) => row.id === path.split('/').at(-1));
      if (index < 0) return route.fulfill({ status: 404 });
      targets.splice(index, 1);
      return route.fulfill({ status: 204 });
    }
    if (path === '/presets')
      return send(
        new URL(route.request().url()).searchParams.get('kind') === preset.kind ? [preset] : [],
      );
    if (path === '/admin/presets' && method === 'GET') return send(presets);
    if (path === '/admin/presets' && method === 'POST') {
      const created = { ...preset, ...body, id: '10000000-0000-4000-8000-000000000002' };
      presets.push(created);
      return send(created, 201);
    }
    if (path === '/admin/media-assets' && method === 'GET') return send([media]);
    if (path === '/admin/media-assets/' + media.id && method === 'PATCH') {
      Object.assign(media, body);
      return send(media);
    }
    return route.fulfill({ status: 404 });
  });
  return { writes, adminReads };
}
for (const [locale, messages] of Object.entries({ en, ms, 'zh-CN': zh })) {
  test(
    'M4-02: localized catalog actions and accessible surfaces in ' + locale,
    async ({ page, baseURL }, info) => {
      test.slow(); // Three full route navigations, axe scans and screenshot attachments per locale.
      if (locale === 'ms') await page.setViewportSize({ width: 390, height: 844 });
      const { writes } = await catalogApi(page, baseURL ?? '');
      const t = messages.catalog;
      const thirdParties = new Set<string>();
      page.on('request', (r) => {
        const host = new URL(r.url()).hostname;
        if (host && host !== '127.0.0.1' && host !== 'localhost') thirdParties.add(host);
      });
      async function verify(screen: string, path: string, title: string) {
        await page.goto('/' + locale + path);
        const main = page.getByRole('main');
        await expect(main.getByRole('heading', { name: title, level: 1 })).toBeVisible();
        await expect(
          main.getByRole('button', {
            name:
              screen === 'targets'
                ? t.targets.add
                : screen === 'presets'
                  ? t.presets.add
                  : t.media.add,
            exact: true,
          }),
        ).toBeVisible();
        await expect(page.locator('html')).toHaveAttribute('lang', locale);
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        ).toBe(true);
        const { violations } = await new AxeBuilder({ page })
          .include('main')
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
          .analyze();
        expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual(
          [],
        );
        const screenshot = info.outputPath(screen + '-' + locale + '.png');
        await main.screenshot({ path: screenshot });
        await info.attach(screen + '-' + locale, {
          path: screenshot,
          contentType: 'image/png',
        });
      }
      await verify('targets', '/settings/distractions', t.targets.title);
      await page.getByLabel(t.targets.value).fill('example.com');
      await page.getByRole('button', { name: t.targets.add, exact: true }).click();
      await expect(page.getByText('example.com', { exact: true })).toBeVisible();
      await page.getByLabel(t.targets.preset).selectOption(preset.id);
      await page.getByRole('button', { name: t.targets.copy, exact: true }).click();
      await expect(page.getByRole('status').filter({ hasText: t.saved })).toBeVisible();
      const category = page.getByRole('combobox', {
        name: t.targets.editCategory.replace('{value}', 'example.com'),
      });
      await category.selectOption('NEWS');
      await expect(category).toHaveValue('NEWS');
      await page
        .getByRole('button', { name: t.targets.remove.replace('{value}', 'example.com') })
        .click();
      await expect(page.getByText('example.com', { exact: true })).toHaveCount(0);
      await expect(page.getByRole('listitem').filter({ hasText: 'youtube.com' })).toBeVisible();
      await verify('presets', '/admin/presets', t.presets.title);
      await page.getByRole('button', { name: t.presets.add, exact: true }).click();
      await page.getByLabel(t.presets.key).fill('catalog-test');
      await page.getByLabel(t.presets.nameKey).fill('presets.catalog-test');
      await page.getByLabel(t.presets.items).fill('https://YouTube.com/');
      await page.getByRole('button', { name: t.save, exact: true }).click();
      await expect
        .poll(
          () => writes.find((w) => w.method === 'POST' && w.path === '/admin/presets')?.body.items,
        )
        .toEqual(['https://YouTube.com/']);
      await expect(page.getByRole('listitem').filter({ hasText: 'catalog-test' })).toBeVisible();
      await verify('media', '/admin/media', t.media.title);
      await page
        .getByRole('button', { name: t.editItem.replace('{name}', 'Ocean'), exact: true })
        .click();
      await page.getByLabel(t.media.name, { exact: true }).fill('Sea');
      await page.getByRole('button', { name: t.save, exact: true }).click();
      await expect
        .poll(
          () =>
            writes.find((w) => w.method === 'PATCH' && w.path.includes('/media-assets/'))?.body
              .title,
        )
        .toBe('Sea');
      await expect(page.getByText('Sea', { exact: true })).toBeVisible();
      expect(writes.find((w) => w.path === '/distraction-targets/from-preset')?.body).toEqual({
        presetId: preset.id,
      });
      expect(thirdParties.size).toBe(0);
      expect(await page.locator('iframe,video,audio').count()).toBe(0);
    },
  );
}
test('ordinary users cannot mount admin editors or issue admin list requests', async ({
  page,
  baseURL,
}) => {
  const { adminReads } = await catalogApi(page, baseURL ?? '', 'USER');
  for (const route of ['presets', 'media']) {
    await page.goto('/en/admin/' + route);
    await expect(page.getByRole('heading', { name: en.catalog.denied })).toBeVisible();
  }
  expect(adminReads).toEqual([]);
});
