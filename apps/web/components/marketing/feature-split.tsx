'use client';

import { useTranslations } from 'next-intl';
import { Icon } from '@fokuslah/ui';
import { motion } from 'framer-motion';
import { Reveal, Stagger, StaggerItem } from '@/components/motion/motion-primitives';

const FEATURES = [
  { id: 'real-analytics', index: '01' },
  { id: 'attention-signals', index: '02' },
  { id: 'distraction-blocking', index: '03' },
] as const;

type FeatureId = (typeof FEATURES)[number]['id'];

const ACTIVE_FEATURE: FeatureId = 'attention-signals';

/**
 * Landing feature split: numbered feature list (02 active) beside a
 * glassmorphic weekly focus report preview, revealed on scroll with
 * staggered rows and a hover-lifting preview (ADR 0028).
 */
export function FeatureSplit() {
  const t = useTranslations('landingFeatures');

  return (
    <section
      aria-labelledby="features-title"
      className="mt-16 rounded-[20px] border border-white/80 bg-white/90 p-6 shadow-[0_8px_30px_rgb(0,0,0,0.03)] backdrop-blur-md dark:border-white/10 dark:bg-white/5 dark:shadow-[0_8px_30px_rgb(0_0_0/0.2)] sm:mt-24 sm:p-8"
    >
      <Reveal>
        <p className="mb-5 inline-flex items-center gap-2 text-sm font-semibold tracking-wide text-ink/60 dark:text-white/60">
          <span className="h-px w-8 bg-ink dark:bg-white" aria-hidden="true" />
          {t('eyebrow')}
        </p>
        <h2
          id="features-title"
          className="text-balance text-3xl font-medium tracking-tight text-ink dark:text-white sm:text-4xl"
        >
          {t('heading')}
        </h2>
      </Reveal>

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-2 lg:gap-10 align-middle">
        <Stagger className="flex flex-col gap-4">
          {FEATURES.map((feature) =>
            feature.id === ACTIVE_FEATURE ? (
              <StaggerItem key={feature.id}>
                <article className="md:-translate-x-3 sm:translate-x-0 rounded-2xl bg-[linear-gradient(180deg,#25262B_0%,#1C1D21_100%)] p-6 shadow-[0_12px_40px_rgb(28_29_33/0.35)] ring-1 ring-inset ring-white/10">
                  <div className="flex items-center gap-4">
                    <span
                      className="text-sm font-semibold tabular-nums text-white/90"
                      aria-hidden="true"
                    >
                      {feature.index}
                    </span>
                    <h3 className="text-lg font-semibold text-white">
                      {t(`features.${feature.id}.title`)}
                    </h3>
                  </div>
                  <p className="mt-3 text-sm ps-8 leading-relaxed text-[#B0B3B8]">
                    {t(`features.${feature.id}.body`)}
                  </p>
                </article>
              </StaggerItem>
            ) : (
              <StaggerItem key={feature.id}>
                <article className="px-6 py-5 sm:px-2 md:py-4">
                  <div className="flex items-baseline gap-4">
                    <span
                      className="text-sm font-semibold tabular-nums text-ink/30 dark:text-white/30"
                      aria-hidden="true"
                    >
                      {feature.index}
                    </span>
                    <h3 className="text-lg font-semibold text-ink dark:text-white">
                      {t(`features.${feature.id}.title`)}
                    </h3>
                  </div>
                  <p className="mt-2 ps-8 text-sm leading-relaxed text-ink/60 dark:text-white/60">
                    {t(`features.${feature.id}.body`)}
                  </p>
                </article>
              </StaggerItem>
            ),
          )}
        </Stagger>
        <motion.div
          initial={{ opacity: 0, y: 28 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1], delay: 0.1 }}
        >
          <motion.div whileHover={{ y: -4 }} transition={{ duration: 0.25, ease: 'easeOut' }}>
            <FeaturePreview />
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
}

const BARS = [
  { day: 'mon', height: 44 },
  { day: 'tue', height: 60 },
  { day: 'wed', height: 40 },
  { day: 'thu', height: 54 },
  { day: 'fri', height: 100 },
  { day: 'sat', height: 36 },
  { day: 'sun', height: 48 },
] as const;

const SELECTED_DAY = 'fri';

function FeaturePreview() {
  const t = useTranslations('landingFeatures.preview');
  const dayLabel = (day: string) => t(`days.${day}`);

  return (
    <div className="bg-mesh-pastel relative flex min-h-80 items-center justify-center overflow-hidden rounded-[20px] p-6 sm:p-10">
      <div className="w-full max-w-md rounded-[20px] border border-white bg-white/75 p-6 shadow-[0_20px_50px_rgb(31_41_55/0.12)] backdrop-blur-[20px] dark:border-white/15 dark:bg-[#1E1F24]/70 dark:shadow-[0_20px_50px_rgb(0_0_0/0.4)] sm:p-7">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-medium text-[#1E2125] dark:text-[#E8E9EB]">{t('title')}</h3>
          <span
            className="grid size-8 place-items-center rounded-full border border-white bg-white/80 text-[#6B7280] shadow-sm dark:border-white/15 dark:bg-white/10 dark:text-[#9DA0A6]"
            aria-hidden="true"
          >
            <svg viewBox="0 0 16 16" className="size-4 fill-current" aria-hidden="true">
              <circle cx="3.5" cy="8" r="1.4" />
              <circle cx="8" cy="8" r="1.4" />
              <circle cx="12.5" cy="8" r="1.4" />
            </svg>
          </span>
        </div>

        <p className="mt-4 text-4xl font-normal tracking-tight text-[#1A1D21] dark:text-white sm:text-[2.75rem]">
          {t('metric')}
        </p>
        <div className="mt-2.5 flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F7ED] px-2.5 py-1 text-xs font-semibold text-[#067647] dark:bg-[#0E2A20] dark:text-[#4ADE80]">
            <Icon name="chart-line" className="size-3.5" aria-hidden="true" />
            {t('trend')}
          </span>
          <span className="text-xs text-[#9CA3AF] dark:text-[#9DA0A6]">{t('trendLabel')}</span>
        </div>

        <figure className="mt-7">
          <svg viewBox="0 0 300 156" className="w-full" role="img" aria-label={t('chartAriaLabel')}>
            <title>{t('chartSummary')}</title>
            <desc>{t('chartSummary')}</desc>
            {/* Bars */}
            {BARS.map((bar, i) => {
              const x = 12 + i * 40;
              const chartHeight = 110;
              const h = (bar.height / 100) * chartHeight;
              const y = 126 - h;
              const selected = bar.day === SELECTED_DAY;
              return (
                <g key={bar.day}>
                  <motion.rect
                    x={x}
                    y={y}
                    width={26}
                    height={h}
                    rx={selected ? 6 : 6}
                    ry={selected ? 6 : 6}
                    className={selected ? 'fill-none' : 'fill-[#C7D2FE] dark:fill-[#4A5578]'}
                    style={{
                      originY: 1,
                      ...(selected ? { fill: 'url(#fri-gradient)' } : {}),
                    }}
                    initial={{ scaleY: 0, opacity: 0 }}
                    whileInView={{ scaleY: 1, opacity: 1 }}
                    viewport={{ once: true, margin: '-80px' }}
                    transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1], delay: 0.25 + i * 0.06 }}
                  />
                </g>
              );
            })}
            {/* Trend overlay */}
            <polyline
              points={BARS.map((bar, i) => {
                const x = 12 + i * 40 + 13;
                const chartHeight = 110;
                const topY = 126 - (bar.height / 100) * chartHeight;
                return `${x},${topY + (110 - (bar.height / 100) * 110) * 0.62 + 10}`;
              }).join(' ')}
              fill="none"
              stroke="#EC4899"
              strokeWidth="1.5"
              strokeDasharray="4 3"
              strokeLinecap="round"
              className="opacity-80"
            />
            <defs>
              <linearGradient id="fri-gradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#3B82F6" />
                <stop offset="100%" stopColor="#1D4ED8" />
              </linearGradient>
            </defs>
          </svg>
          <figcaption>
            <div className="mt-1.5 flex min-w-0 items-center justify-between gap-0.5 px-1">
              {BARS.map((bar) =>
                bar.day === SELECTED_DAY ? (
                  <span
                    key={bar.day}
                    className="inline-flex min-w-0 flex-1 justify-center whitespace-nowrap rounded-full bg-white px-0.5 py-1 text-[10px] font-bold text-[#1A1D21] shadow-sm dark:bg-white/90 dark:text-ink"
                  >
                    {dayLabel(bar.day)}
                  </span>
                ) : (
                  <span
                    key={bar.day}
                    className="inline-flex min-w-0 flex-1 justify-center whitespace-nowrap px-0.5 text-[10px] text-[#9CA3AF] dark:text-[#9DA0A6]"
                  >
                    {dayLabel(bar.day)}
                  </span>
                ),
              )}
            </div>
          </figcaption>
        </figure>
      </div>
    </div>
  );
}
