import { signInFixtureOwner } from './fixtures/password-owner';
import { expect, test, type Page } from '@playwright/test';

async function seedAndSignIn(page: Page): Promise<void> {
  const email = `m2-04-web-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;
  await signInFixtureOwner(page, email, 'M2-04 Web');
}

async function addTask(page: Page, title: string): Promise<void> {
  const quickAdd = page.getByLabel('New task');
  await quickAdd.fill(title);
  await page.getByRole('button', { name: 'Add' }).click();
  await expect(page.getByText(title)).toBeVisible();
}

test('M2-04: start, reload, task completion prompt, pause/resume, stop and history', async ({
  page,
}) => {
  await seedAndSignIn(page);

  await page.goto('/en/tasks');
  await expect(page.getByRole('heading', { name: 'Tasks' })).toBeVisible();
  const firstTask = `Alpha focus ${Date.now()}`;
  const secondTask = `Beta focus ${Date.now()}`;
  await addTask(page, firstTask);
  await addTask(page, secondTask);

  await page.goto('/en/focus');
  await expect(page.getByRole('heading', { name: 'Start a focus session' })).toBeVisible();
  // The first open task is recommended; add the second one as the next task.
  await page.getByLabel(secondTask).check();
  const sessionName = await page.getByLabel('Session name').inputValue();
  expect(sessionName.length).toBeGreaterThan(0);

  const [startResponse] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url().includes('/focus-sessions') && response.request().method() === 'POST',
    ),
    page.getByRole('button', { name: 'Start session' }).click(),
  ]);
  expect(startResponse.status()).toBe(201);

  await expect(page).toHaveURL(/\/en\/focus\/session\/[0-9a-f-]+$/);
  const sessionUrl = page.url();
  const sessionId = sessionUrl.split('/').at(-1) ?? '';
  await expect(page.getByTestId('session-remaining')).toBeVisible();
  await expect(page.getByText('Cycle 1 of 4')).toBeVisible();
  // The display advances from the server snapshot; a local frozen counter would not.
  const remaining = page.getByTestId('session-remaining');
  const firstReading = await remaining.textContent();
  await expect.poll(async () => remaining.textContent(), { timeout: 5_000 }).not.toBe(firstReading);

  // AC-SES-12: reloading the host tab resumes hosting without creating a new session.
  await page.reload();
  await expect(page).toHaveURL(sessionUrl);
  await expect(page.getByTestId('session-remaining')).toBeVisible();
  await expect(page.getByTestId('session-pause-resume')).toBeVisible();
  await expect(page.getByTestId('session-pause-resume')).toHaveAccessibleName('Pause');
  // The observer dialog only appears on observing devices; the host device
  // shows none (its host status is proven by the pause button above).
  await expect(page.getByTestId('observer-session-dialog')).toBeHidden();

  // AC-SES-17: completing the current task keeps the session running and prompts
  // for the next selected task.
  const currentTitle = sessionName;
  const otherTitle = currentTitle === firstTask ? secondTask : firstTask;
  await page.getByLabel(`Mark ${currentTitle} done`).click();
  const prompt = page.getByRole('alertdialog');
  await expect(prompt).toBeVisible();
  await expect(prompt).toContainText(currentTitle);
  await expect(prompt).toContainText(otherTitle);
  await page.getByRole('button', { name: 'Use this task' }).click();
  await expect(prompt).toBeHidden();
  await expect(page.getByTestId('session-remaining')).toBeVisible();

  const [pauseResponse] = await Promise.all([
    page.waitForResponse(
      (response) => response.url().includes('/pause') && response.request().method() === 'POST',
    ),
    page.getByTestId('session-pause-resume').click(),
  ]);
  expect(pauseResponse.status()).toBe(200);
  await expect(page.getByTestId('session-pause-resume')).toHaveAccessibleName('Resume');
  await page.getByTestId('session-pause-resume').click();
  await expect(page.getByTestId('session-pause-resume')).toHaveAccessibleName('Pause');

  await page.getByTestId('session-stop').click();
  await expect(page.getByRole('dialog', { name: 'Stop this session?' })).toBeVisible();
  await page.getByTestId('session-stop-confirm').click();

  await expect(page).toHaveURL(new RegExp(`/en/focus/session/${sessionId}/summary$`));
  await expect(page.getByRole('heading', { name: 'Metrics' })).toBeVisible();
  await expect(page.getByRole('heading', { name: sessionName })).toBeVisible();
  await expect(page.getByText('Stopped')).toBeVisible();

  await page.goto('/en/history');
  await expect(page.getByRole('heading', { name: 'Focus history' })).toBeVisible();
  await expect(page.getByText(sessionName)).toBeVisible();
  await expect(page.getByRole('link', { name: /Open the summary for/ }).first()).toBeVisible();
});

test('AC-SCR-10: timer-only starts and reloads without an extension or tab telemetry', async ({
  page,
}) => {
  let hostMessages = 0;
  let screenOrTabMessages = 0;
  // Count only event names; do not retain socket frames or session credentials.
  page.on('websocket', (socket) =>
    socket.on('framesent', ({ payload }) => {
      if (typeof payload !== 'string') return;
      if (payload.includes('"session:host"')) hostMessages++;
      if (/"(?:screen:[a-z-]+|extension:active-tab)"/.test(payload)) screenOrTabMessages++;
    }),
  );
  await seedAndSignIn(page);
  // Follow the real signed-in navigation before exercising the hard reload below.
  await page
    .getByRole('navigation', { name: 'Primary' })
    .getByRole('link', { name: 'Focus', exact: true })
    .click();
  await expect(page.getByRole('heading', { name: 'Start a focus session' })).toBeVisible();
  await page.getByLabel('Session name').fill('Timer only control');
  await page.getByLabel('Intended activity').fill('Timer only control');
  const [start] = await Promise.all([
    page.waitForResponse(
      (r) =>
        new URL(r.url()).pathname.endsWith('/focus-sessions') && r.request().method() === 'POST',
    ),
    page.getByRole('button', { name: 'Start session' }).click(),
  ]);
  expect(start.status()).toBe(201);
  // The observer dialog only appears on observing devices; this tab is the
  // host (proven by the session:host socket frames counted below), so it
  // shows no dialog.
  await expect(page.getByTestId('observer-session-dialog')).toBeHidden();
  const sessionUrl = page.url();
  const previousHostMessages = hostMessages;
  await page.reload();
  await expect(page).toHaveURL(sessionUrl);
  await expect.poll(() => hostMessages).toBeGreaterThan(previousHostMessages);
  await expect(page.getByTestId('observer-session-dialog')).toBeHidden();
  await expect(page.getByTestId('session-pause-resume')).toHaveAccessibleName('Pause');
  expect(hostMessages).toBeGreaterThan(0);
  expect(screenOrTabMessages).toBe(0);
});

test('M2-04: the host advances a one-minute focus phase without user input', async ({ page }) => {
  test.setTimeout(120_000);
  await seedAndSignIn(page);
  await page.goto('/en/focus');
  await expect(page.getByRole('heading', { name: 'Start a focus session' })).toBeVisible();

  await page.getByLabel('Timer preset').selectOption('CUSTOM');
  await page.getByLabel('Focus minutes').fill('1');
  await page.getByLabel('Short break minutes').fill('1');
  await page.getByLabel('Planned cycles').fill('1');

  const [startResponse] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url().includes('/focus-sessions') && response.request().method() === 'POST',
    ),
    page.getByRole('button', { name: 'Start session' }).click(),
  ]);
  expect(startResponse.status()).toBe(201);

  await expect(page.getByTestId('session-remaining')).toHaveText(/[01]:\d{2}/);
  // §4.4/BR-SES-08: the host calls advance at zero; the server ends the final cycle.
  await expect(page).toHaveURL(/\/en\/focus\/session\/[0-9a-f-]+\/summary$/, {
    timeout: 90_000,
  });
  await expect(page.getByRole('heading', { name: 'Metrics' })).toBeVisible();
});

test('CR-0052: ready resumes the paused timer and shuffle saves a first-party scene', async ({
  page,
}) => {
  await seedAndSignIn(page);
  await page.goto('/en/focus');
  await page.getByLabel('Session name').fill('CR-0052 local focus');
  await page.getByLabel('Session description').fill('Verify active focus controls');
  await page.getByRole('button', { name: 'Start session' }).click();

  const ready = page.getByRole('button', { name: "I'm ready. Start directly." });
  await expect(ready).toBeEnabled();
  const [resume] = await Promise.all([
    page.waitForResponse(
      (response) => response.url().includes('/resume') && response.request().method() === 'POST',
    ),
    ready.click(),
  ]);
  expect(resume.ok()).toBe(true);
  await expect(page.getByTestId('session-pause-resume')).toHaveAccessibleName('Pause');
  await page.getByRole('button', { name: 'Scene background', exact: true }).click();
  const [shuffle] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.url().endsWith('/api/v1/users/me/preferences') &&
        response.request().method() === 'PATCH',
    ),
    page.getByRole('button', { name: 'Help me to pick one' }).click(),
  ]);
  expect(shuffle.ok()).toBe(true);
  const { ambience } = (await shuffle.json()) as {
    ambience: { backgroundScene: string; backgroundAssetId: string | null };
  };
  expect(ambience.backgroundScene).not.toBe('YOUTUBE');
  expect(
    ['FIREPLACE', 'CANYON'].includes(ambience.backgroundScene) || Boolean(ambience.backgroundAssetId),
  ).toBe(true);
});
