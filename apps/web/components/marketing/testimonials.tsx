'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Icon } from '@fokuslah/ui';
import { cn } from '@fokuslah/ui/lib/utils';

const TOTAL = 5;

/**
 * Editorial testimonial carousel: a full-width obsidian band split
 * 3fr/1fr with hairline borders (no radii). The left stage holds the
 * active quote; the right rail holds the monospace counter and the
 * previous/next stack. Always dark, like the bento dark cards.
 */
export function Testimonials() {
  const t = useTranslations('landingTestimonials');
  const [index, setIndex] = useState(0);

  const go = (direction: -1 | 1) => setIndex((current) => (current + direction + TOTAL) % TOTAL);

  return (
    <section
      aria-label={t('sectionLabel')}
      className="mt-16 border-y border-black/10 bg-[#F5F6F7] text-ink dark:border-white/10 dark:bg-[#090A0C] dark:text-white sm:mt-24"
    >
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-[3fr_1fr]">
          {/* Left: active testimonial stage */}
          <div className="relative flex min-h-[420px] flex-col justify-between overflow-hidden bg-[radial-gradient(120%_100%_at_0%_0%,#D3D5FD_0%,rgb(245_246_247/0)_60%)] p-6 py-10 dark:bg-[radial-gradient(120%_100%_at_0%_0%,#384B5E_0%,rgb(9_10_12/0)_60%)] sm:p-10 lg:min-h-[480px]">
            <div className="flex items-center">
              <span className="grid size-12 place-items-center rounded-full bg-lavender text-sm font-bold text-ink ring-4 ring-[#F5F6F7] dark:ring-[#090A0C]">
                {t(`items.${index}.initials`)}
              </span>
              <span className="-ml-2.5 grid size-12 place-items-center rounded-full bg-white ring-4 ring-[#F5F6F7] dark:ring-[#090A0C]">
                <Icon name="target-arrow" className="size-5 text-[#3B82F6]" aria-hidden="true" />
              </span>
            </div>

            <blockquote
              aria-live="polite"
              className="max-w-[650px] text-pretty text-xl font-medium leading-[1.4] text-ink dark:text-white sm:text-2xl lg:text-[28px]"
            >
              {t(`items.${index}.quote`)}
            </blockquote>

            <div>
              <p className="text-sm font-medium text-ink dark:text-white">
                {t(`items.${index}.name`)}
              </p>
              <p className="mt-0.5 text-sm text-ink/60 dark:text-[#9CA3AF]">
                {t(`items.${index}.role`, { company: t(`items.${index}.company`) })}
              </p>
            </div>
          </div>

          {/* Right: counter & navigation rail */}
          <div className="flex flex-col justify-between border-t border-black/10 dark:border-t dark:border-white/10 lg:border-l lg:border-t-0 lg:dark:border-l">
            <p className="px-6 py-6 font-mono text-xs uppercase tracking-widest text-ink/60 dark:text-[#9CA3AF] sm:px-8">
              {index + 1} {t('counterOf')} {TOTAL} //
            </p>
            <div className="mt-auto">
              <button
                type="button"
                onClick={() => go(-1)}
                className="flex w-full items-center justify-between border-t border-black/10 px-6 py-5 text-sm text-ink/60 transition hover:bg-black/5 hover:text-ink focus-visible:outline-2 focus-visible:-outline-offset-4 dark:border-white/10 dark:text-[#9CA3AF] dark:hover:bg-white/5 dark:hover:text-white sm:px-8"
              >
                <Icon name="arrow-left" className="size-4" aria-hidden="true" />
                <span>{t('previous')}</span>
              </button>
              <button
                type="button"
                onClick={() => go(1)}
                className={cn(
                  'flex w-full items-center justify-between border-t border-black/10 px-6 py-5 text-sm text-ink',
                  'transition hover:bg-black/5 focus-visible:outline-2 focus-visible:-outline-offset-4 dark:border-white/10 dark:text-white dark:hover:bg-white/5 sm:px-8',
                )}
              >
                <span>{t('next')}</span>
                <Icon name="arrow-right" className="size-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
