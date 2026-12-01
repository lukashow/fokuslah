// SPIKE M3-01 (never merged): drive the harness in a real, headed Chromium-family browser.
// Usage: node spike/run-chromium.mjs <channel: chrome|msedge> <strategy> [seconds-per-state]
import { chromium } from '@playwright/test';
import { writeFileSync } from 'node:fs';

const [channel = 'chrome', strategy = 'processor', perState = '30'] = process.argv.slice(2);
const seconds = Number(perState);
const base = process.env.SPIKE_URL ?? 'http://127.0.0.1:3399/en/spike-monitoring';
const wait = (s) => new Promise((r) => setTimeout(r, s * 1000));

const browser = await chromium.launch({
  channel,
  headless: false,
  // Auto-accept the permission prompt; frames still come from the real webcam.
  args: ['--use-fake-ui-for-media-stream'],
  // Playwright disables background throttling by default; restore real browser behaviour.
  ignoreDefaultArgs: [
    '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
  ],
});
const context = await browser.newContext({ viewport: { width: 900, height: 700 } });
const page = await context.newPage();
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(String(e)));
const response = await page.goto(base);
const csp = response?.headers()['content-security-policy'] ?? null;

await page.waitForFunction(() => Boolean(window.__spike), null, { timeout: 30_000 });
const started = await page.evaluate((s) => window.__spike.start(s), strategy);
console.log('start:', started, await page.evaluate(() => window.__spike.status()));
if (started !== 'running') {
  console.log({ errors, csp });
  await browser.close();
  process.exit(1);
}

await page.evaluate(() => window.__spike.mark('visible'));
await wait(seconds);

// Hidden tab: another tab in the same window becomes active.
await page.evaluate(() => window.__spike.mark('hidden-tab'));
const other = await context.newPage();
await other.goto('about:blank');
await other.bringToFront();
await wait(seconds);
await page.bringToFront();

// Minimized window through CDP.
const cdp = await context.newCDPSession(page);
const { windowId } = await cdp.send('Browser.getWindowForTarget');
await page.evaluate(() => window.__spike.mark('minimized'));
await cdp.send('Browser.setWindowBounds', { windowId, bounds: { windowState: 'minimized' } });
await wait(seconds);
await cdp.send('Browser.setWindowBounds', { windowId, bounds: { windowState: 'normal' } });
await page.bringToFront();

// Mini window (Document PiP) open while the tab is hidden.
const pipOpened = await page
  .getByRole('button', { name: 'Open mini window' })
  .click()
  .then(() => page.waitForTimeout(1000))
  .then(() => page.evaluate(() => Boolean(window.documentPictureInPicture)))
  .catch(() => false);
await page.evaluate(() => window.__spike.mark('pip'));
await other.bringToFront();
await wait(seconds);
await page.bringToFront();
await page.evaluate(() => window.__spike.mark('end'));

const summary = await page.evaluate(() => window.__spike.summary());
const out = { channel, strategy, pipOpened, csp, errors, summary };
const file = `spike/results-${channel}-${strategy}.json`;
writeFileSync(file, JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
await browser.close();
