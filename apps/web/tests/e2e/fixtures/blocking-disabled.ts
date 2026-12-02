import { expect, type Page } from '@playwright/test';
import en from '../../../messages/en.json';
import { networkChecks } from './blocking-network';

/** Reuse the signed-in owner of the host test: no extra signup or rate-limit exception. */
export async function verifyBlockingDisabled(page: Page, baseURL: string, accessToken: string) {
  const net = networkChecks(page, new URL(baseURL).origin);
  await page.goto('/en/settings/preferences');
  // The settings sidebar replaced the old catalog pill links; same semantics:
  // distraction targets reachable, website blocking absent when the feature is off.
  const navigation = page.getByRole('navigation', { name: en.settings.nav.label });
  await expect(navigation.getByRole('link', { name: en.catalog.targets.title })).toBeVisible();
  await expect(navigation.getByRole('link', { name: en.blocking.title })).toHaveCount(0);
  const direct = await page.goto('/en/settings/blocking');
  // Next can send a streamed 200 before a server notFound(); check the *rendered* surface too.
  expect(direct?.ok() || direct?.status() === 404).toBe(true);
  if (direct?.status() !== 404)
    await expect(page.getByRole('heading', { name: '404', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: en.blocking.title })).toHaveCount(0);
  expect([...net.blockingReads]).toEqual([]);
  expect([...net.prohibited]).toEqual([]);
  const result = await page.request.get('/api/v1/enforcement/settings', {
    headers: { 'X-Client-Type': 'WEB', Authorization: 'Bearer ' + accessToken },
  });
  expect(result.status()).toBe(404);
  expect(await result.json()).toMatchObject({ error: { code: 'FEATURE_DISABLED' } });
}
