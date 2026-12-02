import { expect, it } from 'vitest';
import { createNudgeConsent } from '../src/shared/nudge/consent';
import { memoryArea } from './fixtures/memory-store';
import { mayRequestSiteAccess } from '../src/ui/nudge-preference';
it('shows a Firefox site-only bootstrap action before sign-in, independent from gated optional nudge grants', () => {
  expect(mayRequestSiteAccess('firefox', false, false)).toBe(true);
  expect(mayRequestSiteAccess('chrome', false, false)).toBe(false);
  expect(mayRequestSiteAccess('firefox', true, false)).toBe(false);
  expect(mayRequestSiteAccess('firefox', null, false)).toBe(false);
});
const until = (n: number) => new Date(n).toISOString();
it('neither an installation grant nor a prior owner can enable nudges for another owner', async () => {
  const area = memoryArea(),
    a = createNudgeConsent(area, () => 100);
  expect(await a.enable('A', true)).toBe(false);
  a.observed('A', 1, until(1000));
  expect(await a.enable('A', false)).toBe(false);
  expect(await a.enable('A', true)).toBe(true);
  // Worker wakes with a new authenticated owner but the previous browser grants remain.
  const b = createNudgeConsent(area, () => 200);
  await b.restore('B', true);
  expect(b.available('B')).toBe(false);
  b.observed('B', 2, until(1000));
  expect(b.enabled('B')).toBe(false);
  expect(b.enabled('A')).toBe(false);
  await b.reset();
  expect(b.available('B')).toBe(false);
});
it('a same-owner restart restores consent only with grants and fresh authority, and revocation works when disabled', async () => {
  let now = 100;
  const area = memoryArea(),
    consent = createNudgeConsent(area, () => now);
  consent.observed('A', 1, until(200));
  expect(await consent.enable('A', true)).toBe(true);
  const restart = createNudgeConsent(area, () => now);
  await restart.restore('A', true);
  expect(restart.enabled('A')).toBe(false);
  restart.observed('A', 2, until(900));
  expect(restart.enabled('A')).toBe(true);
  restart.unavailable();
  expect(restart.enabled('A')).toBe(false);
  expect(await restart.enable('A', true)).toBe(false);
  restart.observed('A', 3, until(500));
  now = 501;
  expect(restart.enabled('A')).toBe(false);
  await restart.disable();
  restart.observed('A', 4, until(900));
  expect(restart.enabled('A')).toBe(false);
});
