import { expect, type BrowserContext } from '@playwright/test';
import en from '../../public/_locales/en/messages.json' with { type: 'json' };
import ms from '../../public/_locales/ms/messages.json' with { type: 'json' };
import zh from '../../public/_locales/zh_CN/messages.json' with { type: 'json' };

// The account locale controls web routes, not the OS language in headless Chromium.
// Substitute only the browser message lookup on this page. Layout, buttons and auth are real.
export async function verifyPopupLayout(
  ctx: BrowserContext,
  url: string,
  locale: 'en' | 'ms' | 'zh-CN',
) {
  const page = await ctx.newPage();
  const catalog = { en, ms, 'zh-CN': zh }[locale];
  try {
    await page.addInitScript((messages: Record<string, { message: string }>) => {
      if (location.protocol !== 'chrome-extension:') return;
      const original = chrome.i18n.getMessage.bind(chrome.i18n);
      chrome.i18n.getMessage = (key, args) =>
        (!args && messages[key]?.message) || original(key, args);
    }, catalog);
    await page.goto(url);
    await expect(page.locator('html')).toHaveAttribute('lang', locale);
    for (const width of [320, 368]) {
      await page.setViewportSize({ width, height: 600 });
      for (const key of ['openWeb', 'openSettings', 'openOptions', 'logout'] as const) {
        const button = page.getByRole('button', { name: catalog[key].message, exact: true });
        await expect(button).toBeVisible();
        const fits = await button.evaluate((el) => {
          const main = document.querySelector('main');
          if (!main) return false;
          const frame = main.getBoundingClientRect(),
            style = getComputedStyle(main),
            rect = el.getBoundingClientRect();
          return (
            document.documentElement.scrollWidth <= innerWidth &&
            el.scrollWidth <= el.clientWidth + 1 &&
            rect.left >= frame.left + parseFloat(style.paddingLeft) - 1 &&
            rect.right <= frame.right - parseFloat(style.paddingRight) + 1
          );
        });
        expect(fits, locale + ' ' + width + 'px: ' + catalog[key].message).toBe(true);
      }
    }
  } finally {
    await page.close();
  }
}
