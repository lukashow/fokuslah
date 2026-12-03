'use client';

import { useLocale, useTranslations } from 'next-intl';
import { Icon } from '@fokuslah/ui';
import { motion } from 'framer-motion';
import { BrandLogo } from '@/components/layout/brand-logo';
import { Reveal } from '@/components/motion/motion-primitives';
import { Link } from '@/i18n/navigation';

const SOCIALS = ['brand-x', 'brand-instagram', 'brand-facebook'] as const;

const COLUMNS = ['products', 'customers', 'company'] as const;

type ColumnId = (typeof COLUMNS)[number];

const COLUMN_LINKS: Record<ColumnId, string[]> = {
  products: ['focusSessions', 'analytics', 'calendar', 'tasks', 'blocking'],
  customers: ['successStories', 'guide', 'pomodoro', 'deepWork'],
  company: ['about', 'privacy', 'careers', 'contact'],
};

/**
 * Landing footer: brand column with social links, three link columns
 * and the legal bar. Column links are placeholders (href="#") until
 * real routes exist; the legal bar links to the public privacy and
 * terms pages. Columns reveal in a stagger; links and socials lift
 * on hover (ADR 0028).
 */
export function LandingFooter() {
  const t = useTranslations('landingFooter');
  const tShell = useTranslations('shell');
  const locale = useLocale();
  const year = 2026;

  return (
    <footer className="px-[8%] pb-8 pt-24 bg-white dark:bg-[#1E1F24]">
      <div className="mx-auto max-w-6xl">
        <Reveal>
          <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
            <div>
              <BrandLogo href="/" name={tShell('brand')} size="lg" />
              <p className="mt-4 max-w-[24ch] text-sm leading-relaxed text-[#374151] dark:text-[#B0B3B8]">
                {t('brand.tagline1')}
                <br />
                {t('brand.tagline2')}
              </p>
              <ul className="mt-6 flex items-center gap-2.5">
                {SOCIALS.map((social) => (
                  <li key={social}>
                    <motion.a
                      href="#"
                      className="grid size-10 place-items-center rounded-full bg-white text-ink shadow-[0_2px_8px_rgb(0_0_0/0.06)] transition hover:bg-black/5 focus-visible:outline-2 dark:bg-white/10 dark:text-white dark:shadow-[0_2px_8px_rgb(0_0_0/0.3)] dark:hover:bg-white/15"
                      whileHover={{ y: -3 }}
                      transition={{ duration: 0.2, ease: 'easeOut' }}
                      aria-label={t(`socials.${social}`)}
                    >
                      <Icon name={social} className="size-4.5" />
                    </motion.a>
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
                      <motion.div
                        whileHover={{ x: 3 }}
                        transition={{ duration: 0.2, ease: 'easeOut' }}
                      >
                        <Link
                          href="#"
                          className="rounded-control text-sm text-[#6B7280] transition hover:text-ink focus-visible:outline-2 dark:text-[#9DA0A6] dark:hover:text-white"
                        >
                          {t(`columns.${column}.links.${link}`)}
                        </Link>
                      </motion.div>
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
                  href={`/${locale}/privacy`}
                  className="rounded-control text-xs text-[#6B7280] transition hover:text-ink focus-visible:outline-2 dark:text-[#9DA0A6] dark:hover:text-white"
                >
                  {t('legal.privacy')}
                </a>
                <a
                  href={`/${locale}/terms`}
                  className="rounded-control text-xs text-[#6B7280] transition hover:text-ink focus-visible:outline-2 dark:text-[#9DA0A6] dark:hover:text-white"
                >
                  {t('legal.terms')}
                </a>
              </div>
              <p className="text-xs text-[#6B7280] dark:text-[#9DA0A6]">
                {t('legal.copyright', { year })}
              </p>
            </div>
          </div>
        </Reveal>
      </div>
    </footer>
  );
}
