import { signInFixtureOwner } from './fixtures/password-owner';
import Redis from 'ioredis';
import { expect, test, type Page } from '@playwright/test';

async function seedAndSignIn(page: Page): Promise<string> {
  const email = `m2-02-web-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;
  await signInFixtureOwner(page, email, 'M2-02 Web');
  return email;
}

test.beforeAll(async () => {
  // The suite shares one disposable Redis; clear register limits between specs.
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

test('tasks: quick-add, complete and reorder persist after reload', async ({ page }) => {
  await seedAndSignIn(page);
  await page.goto('/en/tasks');
  await expect(page.getByRole('heading', { name: 'Tasks' })).toBeVisible();

  // FR-TLS-01: the right-column add form creates tasks with optional fields.
  const quickAdd = page.getByLabel('Title', { exact: true });
  await quickAdd.fill('Alpha task');
  await page.getByRole('button', { name: 'Add task' }).click();
  await expect(page.getByText('Alpha task')).toBeVisible();

  await quickAdd.fill('Beta task');
  await page.getByRole('button', { name: 'Add task' }).click();
  await expect(page.getByText('Beta task')).toBeVisible();
  for (const title of ['100% literal', '100x wildcard']) {
    await quickAdd.fill(title);
    await page.getByRole('button', { name: 'Add task' }).click();
    await expect(page.getByText(title)).toBeVisible();
  }

  // FR-TLS-03: search treats % literally.
  await page.getByLabel('Search tasks').fill('100%');
  await expect(page.getByText('100% literal')).toBeVisible();
  await expect(page.getByText('100x wildcard')).toBeHidden();
  await page.getByLabel('Search tasks').fill('');

  // FR-TLS-04: the detail panel shows the task and its linked data.
  await page.getByRole('button', { name: 'Open task details for Beta task' }).click();
  await expect(page.getByRole('heading', { name: 'Task details' })).toBeVisible();
  await expect(page.getByText('Productive time')).toBeVisible();
  await page.getByRole('button', { name: 'Close' }).click();

  // Drag Beta above Alpha and confirm the order survives a reload.
  const betaRow = page.locator('ul li', { hasText: 'Beta task' });
  const alphaRow = page.locator('ul li', { hasText: 'Alpha task' });
  await betaRow.dragTo(alphaRow);
  await page.reload();
  const titles = page.locator('ul li button.flex-1');
  await expect(titles.first()).toHaveText('Beta task');

  await page.getByLabel('Mark Beta task complete').click();
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText('Beta task')).toBeVisible();
  await expect(page.getByText('Alpha task')).toBeHidden();
});
