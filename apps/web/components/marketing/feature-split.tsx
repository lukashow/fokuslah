import { useTranslations } from 'next-intl';
import { Icon } from '@fokuslah/ui';

const FEATURES = [
  { id: 'market-analytics', index: '01' },
  { id: 'predictive-insights', index: '02' },
  { id: 'actionable-recommendations', index: '03' },
] as const;

type FeatureId = (typeof FEATURES)[number]['id'];

const ACTIVE_FEATURE: FeatureId = 'predictive-insights';

/**
 * Static landing section: numbered feature list (02 active) beside a
 * glassmorphic revenue chart preview. Numbers, labels and the highlighted
 * day (Fri) are presentational only.
 */
export function FeatureSplit() {
  const t = useTranslations('landingFeatures');

  return (
    <section
      aria-labelledby="features-title"
      className="mt-16 rounded-[20px] border border-white/80 bg-white/90 p-6 shadow-[0_8px_30px_rgb(0,0,0,0.03)] backdrop-blur-md dark:border-white/10 dark:bg-white/5 dark:shadow-[0_8px_30px_rgb(0_0_0/0.2)] sm:mt-24 sm:p-8"
    >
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

      <div className="mt-8 grid gap-8 lg:grid-cols-2 lg:gap-10">
        <div className="flex flex-col gap-4">
          {FEATURES.map((feature) =>
            feature.id === ACTIVE_FEATURE ? (
              <article
                key={feature.id}
                className="rounded-2xl bg-[linear-gradient(180deg,#25262B_0%,#1C1D21_100%)] p-6 shadow-[0_12px_40px_rgb(28_29_33/0.35)] ring-1 ring-inset ring-white/10"
              >
                <div className="flex items-center gap-4">
                  <span className="grid size-9 shrink-0 place-items-center rounded-[10px] border border-white/15 bg-[#333438]/60 backdrop-blur-sm">
                    <Icon name="chart-bar" className="size-4.5 text-white" aria-hidden="true" />
                  </span>
                  <h3 className="text-xl font-semibold text-white sm:text-2xl">
                    {t(`features.${feature.id}.title`)}
                  </h3>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-[#B0B3B8]">
                  {t(`features.${feature.id}.body`)}
                </p>
              </article>
            ) : (
              <article key={feature.id} className="px-6 py-5 sm:px-2 sm:py-4">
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
                <p className="mt-2 ps-10 text-sm leading-relaxed text-ink/60 dark:text-white/60">
                  {t(`features.${feature.id}.body`)}
                </p>
              </article>
            ),
          )}
        </div>
        <FeaturePreview />
      </div>
    </section>
  );
}

const BARS = [
  { day: 'Mon', height: 44 },
  { day: 'Tue', height: 60 },
  { day: 'Wed', height: 40 },
  { day: 'Thu', height: 54 },
  { day: 'Fri', height: 100 },
  { day: 'Sat', height: 36 },
  { day: 'Sun', height: 48 },
] as const;

const SELECTED_DAY = 'Fri';

function FeaturePreview() {
  const t = useTranslations('landingFeatures.preview');
  const dayLabel = (day: string) =>
    day === SELECTED_DAY ? t('selectedDayLabel') : day;

  return (
    <div className="bg-mesh-pastel relative flex min-h-[420px] items-center justify-center overflow-hidden rounded-[20px] p-6 sm:p-10">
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

        <p className="mt-4 text-4xl font-bold tracking-tight text-[#1A1D21] dark:text-white sm:text-[2.75rem]">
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
          <svg
            viewBox="0 0 300 156"
            className="w-full"
            role="img"
            aria-label={t('chartAriaLabel')}
          >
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
                  <rect
                    x={x}
                    y={y}
                    width={26}
                    height={h}
                    rx={selected ? 6 : 6}
                    ry={selected ? 6 : 6}
                    className={
                      selected ? 'fill-none' : 'fill-[#C7D2FE] dark:fill-[#4A5578]'
                    }
                    style={
                      selected
                        ? {
                            fill: 'url(#fri-gradient)',
                          }
                        : undefined
                    }
                  />
                  {selected && (
                    <g>
                      <rect
                        x={x + 13 - 21}
                        y={y - 24}
                        width={42}
                        height={17}
                        rx={8.5}
                        fill="#1E2A44"
                      />
                      <text
                        x={x + 13}
                        y={y - 12}
                        textAnchor="middle"
                        fill="#FFFFFF"
                        fontSize="9.5"
                        fontWeight="600"
                      >
                        {t('callout')}
                      </text>
                    </g>
                  )}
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
            <div className="mt-1.5 flex items-center justify-between px-1">
              {BARS.map((bar) =>
                bar.day === SELECTED_DAY ? (
                  <span
                    key={bar.day}
                    className="inline-flex w-9 justify-center rounded-full bg-white py-1 text-[10px] font-bold text-[#1A1D21] shadow-sm dark:bg-white/90 dark:text-white"
                  >
                    {dayLabel(bar.day)}
                  </span>
                ) : (
                  <span
                    key={bar.day}
                    className="inline-flex w-9 justify-center text-[10px] text-[#9CA3AF] dark:text-[#9DA0A6]"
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
