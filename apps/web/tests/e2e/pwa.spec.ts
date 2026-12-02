import { expect, test } from '@playwright/test';
import type { MetadataRoute } from 'next';

test('the install manifest, offline cache and service worker stay first-party', async ({
  page,
}) => {
  await page.goto('/en');
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute(
    'href',
    '/manifest.webmanifest',
  );
  const response = await page.request.get('/manifest.webmanifest');
  expect(response.ok()).toBe(true);
  const manifest: MetadataRoute.Manifest = await response.json();
  expect(manifest).toMatchObject({
    display: 'standalone',
    start_url: '/',
    scope: '/',
    name: 'Fokuslah!',
  });
  expect(manifest.icons).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ sizes: '192x192' }),
      expect.objectContaining({ sizes: '512x512', purpose: 'maskable' }),
    ]),
  );
  for (const icon of manifest.icons ?? []) {
    const url = new URL(icon.src, page.url());
    expect(url.origin).toBe(new URL(page.url()).origin);
    const asset = await page.request.get(url.toString());
    expect(asset.ok()).toBe(true);
    const bytes = await asset.body();
    expect(bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(bytes.readUInt32BE(16) + 'x' + bytes.readUInt32BE(20)).toBe(icon.sizes);
  }
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const registration = await navigator.serviceWorker.getRegistration('/');
        return registration?.active?.state;
      }),
    )
    .toBe('activated');
  await page.reload();
  expect(
    await page.evaluate(
      () => new URL(navigator.serviceWorker.controller?.scriptURL ?? location.href).pathname,
    ),
  ).toBe('/sw.js');
  const cached = await page.evaluate(async () => {
    const cache = await caches.open('fokuslah-shell-v1');
    return (await cache.keys()).map((request) => new URL(request.url).pathname);
  });
  expect(cached).toContain('/en/offline');
  expect(cached).toContain('/icons/app-192.png');

  await page.context().setOffline(true);
  await page.goto('/en/dashboard');
  await expect(page.getByRole('heading', { name: 'You are offline' })).toBeVisible();
  await page.context().setOffline(false);
});
