'use client';

import { useTranslations } from 'next-intl';
import { APP_ROUTES } from '@fokuslah/shared';
import { Icon } from '@fokuslah/ui';
import { motion, useReducedMotion } from 'framer-motion';
import { Link } from '@/i18n/navigation';
import { Reveal } from '@/components/motion/motion-primitives';

/**
 * Final CTA banner: light card in light mode (white-to-peach gradient with
 * a faint terracotta wash), warm dark-grey card in dark mode (matching the
 * bento dark cards). Ink/white typography, dark pill buttons with metallic
 * sphere knobs, and concentric ripple rings bleeding off the right edge.
 * The card reveals on scroll; the wash and rings drift slowly (ADR 0028).
 */
export function CtaBanner() {
  const t = useTranslations('landingCta');
  const reduced = useReducedMotion();

  return (
    <section aria-labelledby="cta-title" className="mt-16 sm:my-24">
      <Reveal distance={32}>
        <div className="relative overflow-hidden rounded-[24px] bg-[linear-gradient(135deg,#FFF6ED_0%,#FFFFFF_55%,#FDE2D2_100%)] ring-1 ring-inset ring-black/5 dark:bg-[linear-gradient(135deg,#2A2624_0%,#232226_55%,#2B2320_100%)] dark:ring-white/10">
          {/* Faint terracotta wash behind the headline side */}
          <motion.div
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(80%_120%_at_0%_0%,rgb(168_82_47/0.14)_0%,rgb(168_82_47/0)_60%)] dark:bg-[radial-gradient(80%_120%_at_0%_0%,rgb(168_82_47/0.22)_0%,rgb(168_82_47/0)_60%)]"
            aria-hidden="true"
            animate={reduced ? undefined : { scale: [1, 1.06, 1], opacity: [0.9, 1, 0.9] }}
            transition={{ duration: 12, repeat: Infinity, ease: 'easeInOut' }}
          />
          {/* Concentric ripple rings bleeding off the right edge */}
          <motion.div
            className="pointer-events-none absolute top-1/2 right-0 -translate-y-1/2"
            aria-hidden="true"
            animate={reduced ? undefined : { scale: [1, 1.04, 1] }}
            transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
          >
          <svg viewBox="0 0 260 420" className="h-[420px] w-[260px] sm:h-[520px] sm:w-[320px]">
            {[
              { r: 210, opacity: 0.15 },
              { r: 170, opacity: 0.25 },
              { r: 130, opacity: 0.4 },
              { r: 90, opacity: 0.6 },
            ].map((ring) => (
              <circle
                key={ring.r}
                cx="260"
                cy="210"
                r={ring.r}
                fill="none"
                stroke="currentColor"
                className="text-ink dark:text-white"
                strokeOpacity={ring.opacity}
                strokeWidth="2"
              />
            ))}
            {/* Innermost ring carries the terracotta accent */}
            <circle
              cx="260"
              cy="210"
              r="50"
              fill="none"
              stroke="rgb(168 82 47)"
              strokeOpacity="0.9"
              strokeWidth="2"
            />
          </svg>
        </motion.div>

        <div className="relative p-10 pt-16 pb-16 sm:p-20 shadow-2xl">
          <div className="max-w-[55%]">
            <h2
              id="cta-title"
              className="text-balance text-4xl font-semibold tracking-tight text-ink dark:text-white sm:text-[48px]"
            >
              {t('heading')}
            </h2>
            <p className="mt-3 max-w-[440px] text-base leading-relaxed text-ink/70 dark:text-white/90">
              {t('body')}
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-4">
              <CtaButton href={APP_ROUTES.REGISTER} label={t('primary')} />
              <CtaButton href={APP_ROUTES.LOGIN} label={t('secondary')} />
            </div>
          </div>
        </div>
        </div>
      </Reveal>
    </section>
  );
}

/** Dark pill button with a metallic sphere knob on the right end. */
function CtaButton({ href, label }: { href: string; label: string }) {
  return (
    <motion.span
      className="inline-block"
      whileHover={{ scale: 1.04 }}
      whileTap={{ scale: 0.97 }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
    >
      <Link
        href={href}
        className="inline-flex items-center gap-6 rounded-full bg-ink py-2.5 pl-6 pr-3 text-base font-medium text-white transition-all duration-200 hover:bg-ink/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:bg-aura-dark dark:hover:brightness-125 dark:focus-visible:ring-white dark:focus-visible:ring-offset-[#232226]"
      >
      {label}
      <span
        className="grid size-6 shrink-0 place-items-center rounded-full bg-[radial-gradient(circle_at_30%_30%,#FFFFFF_0%,#E5E7EB_45%,#9CA3AF_100%)] shadow-[inset_0_-2px_3px_rgb(0_0_0/0.18),0_1px_2px_rgb(0_0_0/0.35)]"
        aria-hidden="true"
      >
        <Icon name="arrow-right" className="size-3.5 text-black/70" />
      </span>
      </Link>
    </motion.span>
  );
}
