import { expect, type BrowserContext, type Page, type Request } from '@playwright/test';

import { verifyPopupLayout } from './verify-popup-layout';

// Run while an actual focus session and DNR lock are active. Stub only the two first-party
// landing documents: authentication, registration, popup commands and tab creation are real.
export async function verifyLauncher(
  ctx: BrowserContext,
  popup: Page,
  locale: 'en' | 'ms' | 'zh-CN',
  sessionId: string,
) {
  const prohibited: string[] = [];
  const observe = (request: Request) => {
    const path = new URL(request.url()).pathname;
    if (path.includes('/analytics/') || /\/focus-sessions\/[^/]+\/(pause|resume|end)$/.test(path))
      prohibited.push(path);
  };
  ctx.on('request', observe);
  try {
    await popup.reload();
    await expect(popup.getByRole('status')).toHaveText('Connected');
    const snapshot = await popup.evaluate(
      async () => (await chrome.runtime.sendMessage({ type: 'SNAPSHOT' })).snapshot,
    );
    expect(snapshot).toEqual({
      kind: 'POPUP',
      signedIn: true,
      enforcementAvailable: true,
      status: 'connected',
    });
    await expect(popup.getByRole('button')).toHaveCount(4);
    await expect(popup.locator('.metric, dl')).toHaveCount(0);
    const stale = await popup.evaluate(async (id) => {
      try {
        return (
          (
            await chrome.runtime.sendMessage({
              type: 'SESSION',
              action: 'pause',
              expectedSessionId: id,
            })
          )?.ok === true
        );
      } catch {
        return false;
      }
    }, sessionId);
    expect(stale).toBe(false);
    for (const [label, path] of [
      ['Open Fokuslah!', '/focus'],
      ['Blocking settings', '/settings/blocking'],
    ] as const) {
      const url = 'http://127.0.0.1:3373/' + locale + path;
      await ctx.route(url, (r) =>
        r.fulfill({ contentType: 'text/html', body: '<main>First-party destination</main>' }),
      );
      try {
        const opened = ctx.waitForEvent('page');
        const button = popup.getByRole('button', { name: label, exact: true });
        await button.focus();
        await button.press('Enter');
        const landing = await opened;
        await expect(landing).toHaveURL(url);
        await landing.close();
      } finally {
        await ctx.unroute(url);
      }
    }
    await verifyPopupLayout(ctx, popup.url(), locale);
    expect(prohibited).toEqual([]);
  } finally {
    ctx.off('request', observe);
  }
}
