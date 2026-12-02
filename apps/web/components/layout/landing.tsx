'use client';

import { useTranslations } from 'next-intl';
import { APP_ROUTES } from '@fokuslah/shared';
import { Icon } from '@fokuslah/ui';
import { motion } from 'framer-motion';
import { PillLink } from '@/components/design';
import { useAuthStore } from '@/providers/auth-provider';
import { FeatureBento } from '@/components/marketing/feature-bento';
import { FeatureSplit } from '@/components/marketing/feature-split';
import { LandingAtmosphere } from '@/components/marketing/landing-atmosphere';

const EASE = [0.22, 1, 0.36, 1] as const;

/**
 * Landing hero: page-load transition (staggered eyebrow → heading →
 * description → CTA → note card), ambient floating orbs, hover
 * micro-interaction on the primary CTA. All motion is transform and
 * opacity only (ADR 0028) and disabled under reduced motion.
 */
export function Landing() {
  const t = useTranslations('landing');
  // Signed-in visitors skip the login: the hero CTA (and the CTA banner below)
  // turn into a direct jump into the app.
  const signedIn = useAuthStore((state) => Boolean(state.session));

  return (
    <main id="main-content" tabIndex={-1} className="focus:outline-none">
      <LandingAtmosphere />
	  <div className="relative mx-auto max-w-6xl px-5 py-12 sm:px-8 sm:py-20">
        
        <div className="relative grid items-center gap-12 lg:grid-cols-[1.1fr_0.9fr] lg:gap-20">
          <section aria-labelledby="landing-title">
            <motion.p
              className="mb-5 inline-flex items-center gap-2 text-sm font-semibold tracking-wide text-muted-foreground"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: EASE }}
            >
              <span className="h-px w-8 bg-ink dark:bg-white" aria-hidden="true" />
              {t('eyebrow')}
            </motion.p>
            <motion.h1
              id="landing-title"
              className="max-w-xl text-balance text-5xl font-normal leading-[1.05] tracking-tight text-foreground sm:text-7xl"
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: EASE, delay: 0.08 }}
            >
              {t('heading')}
            </motion.h1>
            <motion.p
              className="mt-6 max-w-lg text-pretty text-lg leading-relaxed text-ink/70 dark:text-white/70"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: EASE, delay: 0.16 }}
            >
              {t('description')}
            </motion.p>
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, ease: EASE, delay: 0.24 }}
            >
              <motion.div
                initial={{ scale: 1 }}
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.98 }}
                transition={{ duration: 0.18, ease: 'easeOut' }}
                className="inline-block"
              >
                <PillLink
                  href={signedIn ? APP_ROUTES.DASHBOARD : APP_ROUTES.LOGIN}
                  size="lg"
                  className="mt-8"
                  suffix={<Icon name="arrow-right" className="size-4" />}
                >
                  {signedIn ? t('actionSignedIn') : t('action')}
                </PillLink>
              </motion.div>
            </motion.div>
          </section>
          <motion.section
            id="focus-note"
            tabIndex={-1}
            aria-labelledby="note-title"
            className="scroll-mt-6 rounded-card border border-white/80 bg-white/90 p-6 text-ink shadow-[0_8px_30px_rgb(0,0,0,0.03)] backdrop-blur-md focus-visible:outline-2 dark:border-white/15 dark:bg-[#1E1F24]/90 dark:text-white dark:shadow-[0_8px_30px_rgb(0_0_0/0.4)] sm:p-9"
            initial={{ opacity: 0, y: 32 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: EASE, delay: 0.32 }}
          >
            <div className="mb-6 flex items-center justify-between border-b border-black/5 pb-5 dark:border-white/10">
              <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
                {t('noteLabel')}
              </p>
              <span className="grid size-10 place-items-center rounded-full bg-lavender dark:bg-white/10">
                <Icon name="target" className="size-5" />
              </span>
            </div>
            <h2 id="note-title" className="text-3xl font-medium tracking-tight">
              {t('noteTitle')}
            </h2>
            <motion.ol
              className="mt-6 list-decimal space-y-4 ps-6 text-base leading-relaxed marker:font-semibold marker:text-ink dark:marker:text-white"
              initial="hidden"
              animate="visible"
              variants={{ hidden: {}, visible: { transition: { staggerChildren: 0.12, delayChildren: 0.5 } } }}
            >
              {(['task', 'space', 'start'] as const).map((step) => (
                <motion.li
                  key={step}
                  className="ps-2"
                  variants={{
                    hidden: { opacity: 0, y: 10 },
                    visible: { opacity: 1, y: 0, transition: { duration: 0.45, ease: EASE } },
                  }}
                >
                  {t(`steps.${step}`)}
                </motion.li>
              ))}
            </motion.ol>
          </motion.section>
        </div>
        <FeatureSplit />
        <FeatureBento />
      </div>
    </main>
  );
}
