import { signInFixtureOwner } from './fixtures/password-owner';
import { expect, test, type Page } from '@playwright/test';
import Redis from 'ioredis';

async function seedAndSignIn(page: Page): Promise<string> {
  const email = `m6-02-web-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;
  await signInFixtureOwner(page, email, 'M6-02 Web');
  return email;
}

test.beforeAll(async () => {
  const target = process.env.REDIS_URL_TEST;
  if (!target) return;
  const redis = new Redis(target, { lazyConnect: true, maxRetriesPerRequest: 1 });
  try {
    await redis.connect();
    await redis.flushdb();
  } finally {
    redis.disconnect();
  }
});

test('hydration: the dashboard checks in the water habit and restores totals', async ({ page }) => {
  await seedAndSignIn(page);
  await page.goto('/en/dashboard');
  const card = page.getByTestId('dashboard-hydration');
  const habits = page.getByTestId('dashboard-today-habits');
  await expect(card).toContainText('0 ml today');

  const add = card.getByRole('button', { name: 'I drank water' });
  for (let glass = 1; glass <= 10; glass += 1) {
    await add.click();
    await expect(card).toContainText(`${glass * 250} ml today`);
  }
  await expect(habits).toContainText('10/10');

  await habits.getByRole('button', { name: 'Undo check-in for Drink water' }).click();
  await expect(card).toContainText('2250 ml today');
  await expect(habits).toContainText('9/10');
});
