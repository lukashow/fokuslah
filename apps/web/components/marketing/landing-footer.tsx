import { getTranslations } from 'next-intl/server';
import { Icon } from '@fokuslah/ui';
import { Link } from '@/i18n/navigation';

const SOCIALS = ['brand-x', 'brand-instagram', 'brand-facebook'] as const;

const COLUMNS = ['products', 'customers', 'company'] as const;

type ColumnId = (typeof COLUMNS)[number];

const COLUMN_LINKS: Record<ColumnId, string[]> = {
  products: ['focusSessions', 'analytics', 'calendar', 'tasks', 'blocking'],
  customers: ['successStories', 'guide', 'reports', 'webinars'],
  company: ['about', 'partnerships', 'compliance', 'careers', 'contact'],
};

/**
 * Landing footer: brand column with social links, three link columns
 * and the legal bar. Links are placeholders (href="#") until real
 * routes exist.
 */
export async function LandingFooter() {
  const t = await getTranslations('landingFooter');
  const year = 2026;

  return (
    <footer className="mt-16 bg-[#F5F6F7] px-[8%] pb-8 pt-16 dark:bg-[#131418] sm:mt-24">
      <div className="mx-auto max-w-6xl">
        <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="grid size-9 place-items-center rounded-[10px] bg-lavender text-ink">
                <Icon name="target-arrow" className="size-5" aria-hidden="true" />
              </span>
              <span className="text-lg font-semibold tracking-tight text-ink dark:text-white">
                {t('brand.name')}
              </span>
            </div>
            <p className="mt-4 max-w-[24ch] text-sm leading-relaxed text-[#374151] dark:text-[#B0B3B8]">
              {t('brand.tagline1')}
              <br />
              {t('brand.tagline2')}
            </p>
            <ul className="mt-6 flex items-center gap-2.5">
              {SOCIALS.map((social) => (
                <li key={social}>
                  <a
                    href="#"
                    className="grid size-10 place-items-center rounded-full bg-white text-ink shadow-[0_2px_8px_rgb(0_0_0/0.06)] transition hover:bg-black/5 focus-visible:outline-2 dark:bg-white/10 dark:text-white dark:shadow-[0_2px_8px_rgb(0_0_0/0.3)] dark:hover:bg-white/15"
                    aria-label={t(`socials.${social}`)}
                  >
                    <Icon name={social} className="size-4.5" />
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {COLUMNS.map((column) => (
            <nav key={column} aria-labelledby={`footer-${column}`}>
              <h2
                id={`footer-${column}`}
                className="text-sm font-semibold text-[#111827] dark:text-white"
              >
                {t(`columns.${column}.title`)}
              </h2>
              <ul className="mt-4 flex flex-col gap-4">
                {COLUMN_LINKS[column].map((link) => (
                  <li key={link}>
                    <Link
                      href="#"
                      className="rounded-control text-sm text-[#6B7280] transition hover:text-ink focus-visible:outline-2 dark:text-[#9DA0A6] dark:hover:text-white"
                    >
                      {t(`columns.${column}.links.${link}`)}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <div className="mt-12 border-t border-[#E5E7EB] pt-6 dark:border-white/10">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-6">
              <a
                href="#"
                className="rounded-control text-xs text-[#6B7280] transition hover:text-ink focus-visible:outline-2 dark:text-[#9DA0A6] dark:hover:text-white"
              >
                {t('legal.terms')}
              </a>
              <a
                href="#"
                className="rounded-control text-xs text-[#6B7280] transition hover:text-ink focus-visible:outline-2 dark:text-[#9DA0A6] dark:hover:text-white"
              >
                {t('legal.privacy')}
              </a>
            </div>
            <p className="text-xs text-[#6B7280] dark:text-[#9DA0A6]">
              {t('legal.copyright', { year })}
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
