'use client';

import { useTranslations } from 'next-intl';
import { APP_ROUTES } from '@fokuslah/shared';
import { Icon } from '@fokuslah/ui';
import { motion, useReducedMotion } from 'framer-motion';
import { PillLink } from '@/components/design';
import { useAuthStore } from '@/providers/auth-provider';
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
  // Signed-in visitors skip register/login: both buttons jump into the app.
  const signedIn = useAuthStore((state) => Boolean(state.session));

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

        <div className="relative p-6 pt-12 pb-12 sm:p-20 shadow-2xl border">
          <div className="sm:max-w-[55%]">
            <h2
              id="cta-title"
              className="text-balance text-3xl font-semibold tracking-tight text-ink dark:text-white sm:text-[48px]"
            >
              {t('heading')}
            </h2>
            <p className="mt-3 max-w-[440px] text-base leading-relaxed text-ink/70 dark:text-white/90">
              {t('body')}
            </p>
            <div className="mt-9 flex flex-col items-stretch gap-4 sm:flex-row sm:flex-wrap sm:items-center">
              {signedIn ? (
                <CtaButton href={APP_ROUTES.DASHBOARD} label={t('primarySignedIn')} />
              ) : (
                <>
                  <CtaButton href={APP_ROUTES.REGISTER} label={t('primary')} />
                  <CtaButton href={APP_ROUTES.LOGIN} label={t('secondary')} />
                </>
              )}
            </div>
          </div>
        </div>
        </div>
      </Reveal>
    </section>
  );
}

/** CTA buttons on the shared pill recipe, with the same arrow suffix as hero and bento. */
function CtaButton({ href, label }: { href: string; label: string }) {
  return (
    <motion.span
      className="flex sm:inline-block"
      whileHover={{ scale: 1.04 }}
      whileTap={{ scale: 0.97 }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
    >
      <PillLink
        href={href}
        size="lg"
        className="w-full justify-between gap-6 py-2.5 pl-6 pr-3 sm:w-auto sm:justify-center"
        suffix={<Icon name="arrow-right" className="size-4" />}
      >
        {label}
      </PillLink>
    </motion.span>
  );
}
