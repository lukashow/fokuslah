import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { landings } from './locales';

type LegalPage = {
  path: string;
  /** Heading of the first content section (localized). */
  section: Record<(typeof landings)[number]['locale'], string>;
};

const pages: LegalPage[] = [
  {
    path: 'privacy',
    section: {
      en: 'Who we are',
      ms: 'Tentang kami',
      'zh-CN': '关于我们',
    },
  },
  {
    path: 'terms',
    section: {
      en: 'Accepting these terms',
      ms: 'Menerima terma ini',
      'zh-CN': '接受本条款',
    },
  },
];

for (const { locale } of landings) {
  for (const page of pages) {
    // reducedMotion disables the ADR 0028 reveal transforms, but the opacity
    // fade still runs; scrolling the last section into view and waiting for
    // the reveals to settle means axe samples final colors, not blends.
    test.use({ reducedMotion: 'reduce' });
    test(`@smoke legal: ${locale} ${page.path} page renders localized sections and passes axe`, async ({
      page: browser,
    }) => {
      await browser.goto(`/${locale}/${page.path}`);
      const firstHeading = browser
        .getByRole('main')
        .getByRole('heading', { name: page.section[locale], level: 2 });
      await expect(firstHeading).toBeVisible();
      // Trigger every once-only reveal, then let the fade finish (0.6 s max).
      await browser.mouse.wheel(0, 4000);
      await firstHeading.waitFor({ state: 'visible', timeout: 5_000 });
      await browser.waitForTimeout(800);
      const scan = await new AxeBuilder({ page: browser })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(
        scan.violations.filter(({ impact }) => impact === 'serious' || impact === 'critical'),
      ).toEqual([]);
    });
  }
}

const footerLegalLinkNames: Record<
  (typeof landings)[number]['locale'],
  {
    privacy: string;
    terms: string;
  }
> = {
  en: { privacy: 'Privacy Policy', terms: 'Terms of Use' },
  ms: { privacy: 'Polisi Privasi', terms: 'Terma Penggunaan' },
  'zh-CN': { privacy: '隐私政策', terms: '使用条款' },
};

for (const { locale } of landings) {
  test(`landing footer links to the ${locale} privacy and terms pages`, async ({ page }) => {
    await page.goto(`/${locale}`);
    await page
      .getByRole('contentinfo')
      .getByRole('link', { name: footerLegalLinkNames[locale].privacy })
      .click();
    await expect(page).toHaveURL(new RegExp(`/${locale}/privacy$`));
    await page
      .getByRole('contentinfo')
      .getByRole('link', { name: footerLegalLinkNames[locale].terms })
      .click();
    await expect(page).toHaveURL(new RegExp(`/${locale}/terms$`));
  });
}
