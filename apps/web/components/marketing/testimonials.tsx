'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { AnimatePresence, motion } from 'framer-motion';
import { Icon } from '@fokuslah/ui';
import { cn } from '@fokuslah/ui/lib/utils';
import { Reveal } from '@/components/motion/motion-primitives';

const TOTAL = 5;

const EASE = [0.22, 1, 0.36, 1] as const;

/**
 * Editorial testimonial carousel: a full-width obsidian band split
 * 3fr/1fr with hairline borders (no radii). The left stage holds the
 * active quote; the right rail holds the monospace counter and the
 * previous/next stack. Always dark, like the bento dark cards.
 * Quotes crossfade with a subtle rise; the band reveals on scroll.
 */
export function Testimonials() {
  const t = useTranslations('landingTestimonials');
  const [index, setIndex] = useState(0);

  const go = (direction: -1 | 1) => setIndex((current) => (current + direction + TOTAL) % TOTAL);

  return (
    <section
      aria-label={t('sectionLabel')}
      className="border-y border-black/10 bg-[radial-gradient(60%_120%_at_0%_0%,rgb(253_226_210/0.55)_0%,rgb(245_246_247/0)_65%)] text-ink dark:border-white/10 dark:bg-[radial-gradient(60%_120%_at_0%_0%,rgb(92_62_48/0.35)_0%,rgb(9_10_12/0)_65%)] dark:text-white"
    >
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <Reveal className="grid grid-cols-1 lg:grid-cols-[3fr_1fr]">
          {/* Left: active testimonial stage */}
          <div className="relative flex min-h-[420px] flex-col justify-between py-10 lg:min-h-[480px]">
            <div className="flex items-center">
              <span className="grid size-12 place-items-center rounded-full bg-lavender text-sm font-bold text-ink ring-4 ring-[#F5F6F7]/50 dark:ring-[#090A0C]/50">
                {t(`items.${index}.initials`)}
              </span>
              <span className="-ml-2.5 grid size-12 place-items-center rounded-full bg-white ring-4 ring-[#F5F6F7]/50 dark:ring-[#090A0C]/50">
                <Icon name="target-arrow" className="size-5 text-[#3B82F6]" aria-hidden="true" />
              </span>
            </div>

            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={index}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.4, ease: EASE }}
              >
                <blockquote
                  aria-live="polite"
                  className="max-w-[650px] text-pretty text-xl font-medium leading-[1.4] text-ink dark:text-white sm:text-2xl lg:text-[28px]"
                >
                  {t(`items.${index}.quote`)}
                </blockquote>
                <div className="mt-8">
                  <p className="text-sm font-medium text-ink dark:text-white">
                    {t(`items.${index}.name`)}
                  </p>
                  <p className="mt-0.5 text-sm text-ink/60 dark:text-[#9CA3AF]">
                    {t(`items.${index}.role`, { company: t(`items.${index}.company`) })}
                  </p>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Right: counter & navigation rail */}
          <div className="flex flex-col justify-between border-black/10 dark:border-white/10 lg:border-l lg:dark:border-l">
            <p className="px-6 py-6 font-ink text-xs uppercase tracking-widest text-ink/60 dark:text-[#9CA3AF] sm:px-8">
              <span className="tabular-nums" data-testid="testimonial-counter">
                {index + 1}
              </span>{' '}
              {t('counterOf')} {TOTAL}
            </p>
            <div className="mt-auto">
              <motion.button
                type="button"
                onClick={() => go(-1)}
                whileHover={{ x: -3 }}
                whileTap={{ scale: 0.98 }}
                transition={{ duration: 0.2, ease: 'easeOut' }}
                className="flex w-full items-center justify-between border-t border-black/10 px-6 py-5 text-sm text-ink/60 transition hover:bg-black/5 hover:text-ink focus-visible:outline-2 focus-visible:-outline-offset-4 dark:border-white/10 dark:text-[#9CA3AF] dark:hover:bg-white/5 dark:hover:text-white sm:px-8"
              >
                <Icon name="arrow-left" className="size-4" aria-hidden="true" />
                <span>{t('previous')}</span>
              </motion.button>
              <motion.button
                type="button"
                onClick={() => go(1)}
                whileHover={{ x: 3 }}
                whileTap={{ scale: 0.98 }}
                transition={{ duration: 0.2, ease: 'easeOut' }}
                className={cn(
                  'flex w-full items-center justify-between border-t border-black/10 px-6 py-5 text-sm text-ink',
                  'transition hover:bg-black/5 focus-visible:outline-2 focus-visible:-outline-offset-4 dark:border-white/10 dark:text-white dark:hover:bg-white/5 sm:px-8',
                )}
              >
                <span>{t('next')}</span>
                <Icon name="arrow-right" className="size-4" aria-hidden="true" />
              </motion.button>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
