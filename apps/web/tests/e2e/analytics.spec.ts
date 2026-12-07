import { signInFixtureOwner } from './fixtures/password-owner';
import { expect, test, type Page } from '@playwright/test';

async function seedAndSignIn(page: Page): Promise<void> {
  const email = `m2-05-web-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;
  await signInFixtureOwner(page, email, 'M2-05 Web');
}

async function addTask(page: Page, title: string): Promise<void> {
  const quickAdd = page.getByLabel('New task');
  await quickAdd.fill(title);
  await page.getByRole('button', { name: 'Add' }).click();
  await expect(page.getByText(title)).toBeVisible();
}

test('M2-05: dashboard and analytics render after a completed short session', async ({ page }) => {
  await seedAndSignIn(page);
  const taskTitle = `Analytics task ${Date.now()}`;
  await addTask(page, taskTitle);

  await page.goto('/en/focus');
  await expect(page.getByRole('heading', { name: 'Start a focus session' })).toBeVisible();
  await page.getByLabel(taskTitle).check();
  const sessionName = await page.getByLabel('Session name').inputValue();

  const [startResponse] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url().includes('/focus-sessions') && response.request().method() === 'POST',
    ),
    page.getByRole('button', { name: 'Start session' }).click(),
  ]);
  expect(startResponse.status()).toBe(201);
  await expect(page).toHaveURL(/\/en\/focus\/session\/[0-9a-f-]+$/);
  const sessionId = page.url().split('/').at(-1) ?? '';

  // Let the server-side timer record at least one second of focus time.
  const remaining = page.getByTestId('session-remaining');
  const firstReading = await remaining.textContent();
  await expect.poll(async () => remaining.textContent(), { timeout: 6_000 }).not.toBe(firstReading);

  await page.getByTestId('session-stop').click();
  await expect(page.getByRole('dialog', { name: 'Stop this session?' })).toBeVisible();
  await page.getByTestId('session-stop-confirm').click();
  await expect(page).toHaveURL(new RegExp(`/en/focus/session/${sessionId}/summary$`));

  await page.goto('/en/dashboard');
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Goal progress' })).toBeVisible();
  await expect(page.getByText('Daily goal')).toBeVisible();
  await expect(page.getByText('Weekly goal')).toBeVisible();
  await expect(page.getByText('Monthly goal')).toBeVisible();
  await expect(page.getByRole('link', { name: /Open analytics/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Today’s sessions' })).toBeVisible();
  await expect(page.getByText(sessionName).first()).toBeVisible();

  await page.getByRole('link', { name: /Open analytics/ }).click();
  await expect(page).toHaveURL(/\/en\/analytics$/);
  await expect(page.getByRole('heading', { name: 'Analytics' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Day' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Week' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Month' })).toBeVisible();
});
