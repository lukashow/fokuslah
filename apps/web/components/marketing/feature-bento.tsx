'use client';

import { useTranslations } from 'next-intl';
import { Icon } from '@fokuslah/ui';
import { motion, useReducedMotion } from 'framer-motion';
import { pillButtonClasses } from '@/components/design';
import { Reveal, Stagger, StaggerItem } from '@/components/motion/motion-primitives';

/**
 * Bento grid below the feature split: two light cards, one dark
 * collaborative card and one tall illustrative card. Card copy is
 * translated; chart figures and names are presentational demo data.
 * Cards reveal in a staggered cascade and lift on hover (ADR 0028).
 */
export function FeatureBento() {
  const t = useTranslations('landingBento');

  return (
    <section aria-labelledby="bento-title" className="mt-16 sm:mt-24">
      <Reveal>
        <p className="mb-5 inline-flex items-center gap-2 text-sm font-semibold tracking-wide text-ink/60 dark:text-white/60">
          <span className="h-px w-8 bg-ink dark:bg-white" aria-hidden="true" />
          {t('eyebrow')}
        </p>
        <h2
          id="bento-title"
          className="text-balance text-3xl font-medium tracking-tight text-ink dark:text-white sm:text-4xl"
        >
          {t('heading')}
        </h2>
      </Reveal>

      <Stagger className="mt-8 grid grid-cols-1 gap-5 lg:grid-cols-3 lg:grid-rows-[auto_auto]" gap={0.1}>
        <StaggerItem className="lg:row-start-1">
          <BentoCardShell>
            <DashboardCard />
          </BentoCardShell>
        </StaggerItem>
        <StaggerItem className="lg:col-span-2 lg:col-start-2 lg:row-start-1">
          <BentoCardShell>
            <InvestmentCard />
          </BentoCardShell>
        </StaggerItem>
        <StaggerItem className="lg:col-span-2 lg:row-start-2">
          <BentoCardShell>
            <EcoHomesCard />
          </BentoCardShell>
        </StaggerItem>
        <StaggerItem className="lg:row-start-2">
          <BentoCardShell>
            <CollaborativeCard />
          </BentoCardShell>
        </StaggerItem>
      </Stagger>
    </section>
  );
}

/** Wraps a bento card with the shared hover-lift micro-interaction. */
function BentoCardShell({ children }: { children: React.ReactNode }) {
  const reduced = useReducedMotion();
  return (
    <motion.div
      className="h-full"
      whileHover={reduced ? undefined : { y: -4 }}
      transition={{ duration: 0.25, ease: 'easeOut' }}
    >
      {children}
    </motion.div>
  );
}

/* ------------------------------------------------------------------ */
/* A. Top-left: Unified dashboard (1x1, light)                        */
/* ------------------------------------------------------------------ */

function DashboardCard() {
  const t = useTranslations('landingBento.dashboard');

  return (
    <article className="relative overflow-hidden rounded-[20px] border bottom-0 border-black/5 bg-white p-6 shadow-[0_8px_30px_rgb(0_0_0/0.03)] dark:border-white/10 dark:bg-white/5 dark:shadow-[0_8px_30px_rgb(0_0_0/0.2)]">
      <h3 className="text-xl font-semibold text-ink dark:text-white">{t('title')}</h3>
      <p className="mt-2 max-w-xs text-sm leading-relaxed text-ink/60 dark:text-white/60">
        {t('body')}
      </p>
      <DashboardPreview />
    </article>
  );
}

/** Cropped mini-card carousel peeking from the bottom edge. */
function DashboardPreview() {
  const t = useTranslations('landingBento.dashboard');
  return (
    <div
      className="pointer-events-none absolute inset-x-0 sm:bottom=0 overflow-hidden translate-y-30"
      aria-hidden="true"
    >
      <div className="flex items-end justify-center gap-3 px-6">
        {/* Left: peeking bar chart */}
        <div className="w-24 shrink-0 rounded-t-[10px] border border-black/5 bg-mist p-2.5 pb-1 dark:border-white/10 dark:bg-white/5">
          <svg viewBox="0 0 40 34" className="w-full">
            {[
              [6, 16],
              [12, 11],
              [18, 20],
              [24, 8],
              [30, 14],
            ].map(([x, h]) => (
              <rect key={x} x={x} y={34 - h} width={5} height={h} rx={2} fill="#C7D2FE" />
            ))}
          </svg>
        </div>
        {/* Center: weekly trend chart */}
        <div className="w-40 shrink-0 rounded-t-[10px] border border-black/5 bg-white p-3 dark:border-white/10 dark:bg-[#1E1F24]">
          <p className="text-[10px] font-semibold text-ink/70 dark:text-white/70">
            {t('preview.trends')}
          </p>
          <svg viewBox="0 0 130 56" className="mt-1 w-full">
            <defs>
              <linearGradient id="trend-hatch" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#FDA4AF" />
                <stop offset="100%" stopColor="#818CF8" />
              </linearGradient>
              <pattern
                id="hatch"
                width="5"
                height="5"
                patternTransform="rotate(45)"
                patternUnits="userSpaceOnUse"
              >
                <line x1="0" y1="0" x2="0" y2="5" stroke="url(#trend-hatch)" strokeWidth="2.5" />
              </pattern>
            </defs>
            <path
              d="M2 46 C 20 44, 30 34, 46 36 S 70 44, 88 30 S 110 18, 128 22 L128 54 L2 54 Z"
              fill="url(#hatch)"
              opacity="0.6"
            />
            <line
              x1="64"
              y1="6"
              x2="64"
              y2="54"
              stroke="#9CA3AF"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
            <rect x="48" y="2" width="32" height="13" rx="6.5" fill="#111827" />
            <text x="64" y="11.5" textAnchor="middle" fill="#FFFFFF" fontSize="8" fontWeight="600">
              {t('preview.trendCallout')}
            </text>
            <text x="16" y="54.5" textAnchor="middle" fill="#9CA3AF" fontSize="7">
              {t('preview.monthStart')}
            </text>
            <text x="106" y="54.5" textAnchor="middle" fill="#9CA3AF" fontSize="7">
              {t('preview.monthEnd')}
            </text>
          </svg>
        </div>
        {/* Right: peeking schedule strip */}
        <div className="w-24 shrink-0 rounded-t-[10px] border border-black/5 bg-mist p-2.5 dark:border-white/10 dark:bg-white/5">
          <div className="flex gap-1.5">
            <span className="flex-1 rounded-md bg-[linear-gradient(180deg,#FDA4AF_0%,#EC4899_100%)] py-2 text-center text-[8px] font-bold text-white">
              15
            </span>
            <span className="flex-1 rounded-md bg-black/5 py-2 text-center text-[8px] font-medium text-ink/60 dark:bg-white/10 dark:text-white/60">
              16
            </span>
            <span className="flex-1 rounded-md bg-black/5 py-2 text-center text-[8px] font-medium text-ink/60 dark:bg-white/10 dark:text-white/60">
              17
            </span>
          </div>
        </div>
      </div>
      {/* Soft bottom fade */}
      <div className="absolute inset-x-0 bottom-0 h-16 bg-[linear-gradient(180deg,rgb(255_255_255/0)_0%,rgb(255_255_255/0.9)_75%)] dark:bg-[linear-gradient(180deg,rgb(20_20_24/0)_0%,rgb(20_20_24/0.85)_75%)]" />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* B. Bottom-right: Study rooms (1x1, dark)                           */
/* ------------------------------------------------------------------ */

const GLOBE_PEOPLE = [
  { id: 'robert', style: { top: '6%', right: '2%' } },
  { id: 'jennifer', style: { top: '44%', left: '0%' } },
  { id: 'elizabeth', style: { bottom: '8%', right: '4%' } },
] as const;

function CollaborativeCard() {
  const t = useTranslations('landingBento.collaborative');
  const reduced = useReducedMotion();

  return (
    <article className="relative h-full overflow-hidden rounded-[20px] bg-[linear-gradient(180deg,#25262B_0%,#1C1D21_100%)] p-6 shadow-[0_12px_40px_rgb(28_29_33/0.35)] ring-1 ring-inset ring-white/10">
      <motion.div
        className="pointer-events-none absolute -bottom-24 left-1/2 h-48 w-48 -translate-x-1/2 rounded-full bg-[radial-gradient(circle,rgb(99_102_241/0.35)_0%,rgb(139_92_246/0.12)_55%,transparent_70%)]"
        aria-hidden="true"
        animate={reduced ? undefined : { scale: [1, 1.12, 1], opacity: [0.85, 1, 0.85] }}
        transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}
      />
      <h3 className="relative text-xl font-semibold text-white">{t('title')}</h3>
      <p className="relative mt-2 max-w-xs text-sm leading-relaxed text-[#B0B3B8]">{t('body')}</p>
      <div className="relative mt-4 h-44">
        <WireframeGlobe />
        {GLOBE_PEOPLE.map((person, i) => (
          <motion.span
            key={person.id}
            className="absolute inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/10 py-1 pl-1 pr-3 backdrop-blur-[12px]"
            style={person.style}
            animate={reduced ? undefined : { y: [0, -5, 0] }}
            transition={{ duration: 5 + i * 1.2, repeat: Infinity, ease: 'easeInOut' }}
          >
            <span className="grid size-6 place-items-center rounded-full bg-lavender text-[9px] font-bold text-ink">
              {t(`people.${person.id}.initials`)}
            </span>
            <span className="whitespace-nowrap text-[11px] font-medium text-white">
              {t(`people.${person.id}.name`)}
            </span>
          </motion.span>
        ))}
      </div>
    </article>
  );
}

/** Translucent wireframe globe, cropped at the bottom edge. */
function WireframeGlobe() {
  return (
    <svg
      viewBox="0 0 200 120"
      className="absolute bottom-[-18px] left-1/2 w-64 -translate-x-1/2"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="globe-glow" cx="50%" cy="42%" r="65%">
          <stop offset="0%" stopColor="#8B5CF6" stopOpacity="0.5" />
          <stop offset="55%" stopColor="#6366F1" stopOpacity="0.25" />
          <stop offset="100%" stopColor="#6366F1" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="100" cy="56" r="50" fill="url(#globe-glow)" />
      <circle
        cx="100"
        cy="56"
        r="44"
        fill="none"
        stroke="#8B5CF6"
        strokeOpacity="0.55"
        strokeWidth="1"
      />
      <ellipse
        cx="100"
        cy="56"
        rx="44"
        ry="17"
        fill="none"
        stroke="#8B5CF6"
        strokeOpacity="0.4"
        strokeWidth="1"
      />
      <ellipse
        cx="100"
        cy="56"
        rx="17"
        ry="44"
        fill="none"
        stroke="#8B5CF6"
        strokeOpacity="0.4"
        strokeWidth="1"
      />
      <ellipse
        cx="100"
        cy="56"
        rx="34"
        ry="44"
        fill="none"
        stroke="#8B5CF6"
        strokeOpacity="0.25"
        strokeWidth="1"
      />
      <ellipse
        cx="100"
        cy="56"
        rx="44"
        ry="34"
        fill="none"
        stroke="#6366F1"
        strokeOpacity="0.25"
        strokeWidth="1"
      />
      <line x1="56" y1="56" x2="144" y2="56" stroke="#6366F1" strokeOpacity="0.3" strokeWidth="1" />
      <line
        x1="100"
        y1="12"
        x2="100"
        y2="100"
        stroke="#6366F1"
        strokeOpacity="0.3"
        strokeWidth="1"
      />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* C. Top-right wide: focus streak (2x1, warm mesh)                   */
/* ------------------------------------------------------------------ */

const STREAK_LEADERS = [
  {
    id: 'emily',
    hours: '68h',
    completedTicks: 19,
    barColor: '#10B981',
  },
  {
    id: 'bruce',
    hours: '41h',
    completedTicks: 13,
    barColor: '#3B82F6',
  },
] as const;

function hasBadge(id: string): id is 'emily' {
  return id === 'emily';
}

const TOTAL_TICKS = 28;

function InvestmentCard() {
  const t = useTranslations('landingBento.investment');

  return (
    <article className="bg-mesh-warm relative overflow-hidden rounded-[20px] p-6 sm:p-8">
      <div className="grid items-end gap-8 sm:grid-cols-2">
        <div className="relative z-10 pb-2">
          <h3 className="max-w-xs text-balance text-2xl font-semibold leading-tight text-ink dark:text-white sm:text-3xl">
            {t('title')}
          </h3>
          <p className="mt-3 max-w-sm text-sm leading-relaxed text-ink/60 dark:text-white/60 sm:text-base">
            {t('body')}
          </p>
          <a
            href="#features-title"
            className={pillButtonClasses({
              variant: 'primary',
              size: 'md',
              className: 'mt-6 dark:bg-white dark:text-ink dark:hover:bg-white/85',
            })}
          >
            {t('cta')}
            <Icon name="arrow-right" className="size-4" />
          </a>
        </div>
        <LeadAgentsWidget />
      </div>
    </article>
  );
}

function LeadAgentsWidget() {
  const t = useTranslations('landingBento.investment');
  return (
    <div className="relative z-10 mx-auto w-full max-w-md rotate-[-4deg] rounded-[20px] border border-white bg-white/75 p-5 shadow-[0_20px_50px_rgb(31_41_55/0.15)] backdrop-blur-[20px] dark:border-white/15 dark:bg-[#1E1F24]/70 dark:shadow-[0_20px_50px_rgb(0_0_0/0.4)]">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-semibold text-ink dark:text-white">{t('agents.title')}</h4>
        <span
          className="grid size-7 place-items-center rounded-full border border-white bg-white/80 text-[#6B7280] shadow-sm dark:border-white/15 dark:bg-white/10 dark:text-[#9DA0A6]"
          aria-hidden="true"
        >
          <svg viewBox="0 0 16 16" className="size-3.5 fill-current">
            <circle cx="3.5" cy="8" r="1.4" />
            <circle cx="8" cy="8" r="1.4" />
            <circle cx="12.5" cy="8" r="1.4" />
          </svg>
        </span>
      </div>
      <div className="mt-4 space-y-4">
        {STREAK_LEADERS.map((leader, index) => (
          <div key={leader.id} className={index > 0 ? 'opacity-70' : undefined}>
            <div className="flex items-center gap-3">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-sage text-[10px] font-bold text-ink">
                {t(`agents.${leader.id}.initials`)}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5">
                    <span className="text-sm font-semibold text-ink dark:text-white">
                      {t(`agents.${leader.id}.name`)}
                    </span>
                    {hasBadge(leader.id) ? (
                      <span className="rounded-full bg-peach px-1.5 py-0.5 text-[9px] font-bold text-ink">
                        {t(`agents.${leader.id}.badge`)}
                      </span>
                    ) : null}
                  </span>
                  <span className="text-sm font-semibold tabular-nums text-ink dark:text-white">
                    {leader.hours}
                  </span>
                </div>
                {/* Segmented tick progress bar */}
                <div className="mt-2 flex gap-[3px]" aria-hidden="true">
                  {Array.from({ length: TOTAL_TICKS }, (_, i) => (
                    <span
                      key={i}
                      className="h-1.5 flex-1 rounded-full bg-black/10 dark:bg-white/15"
                      style={
                        i < leader.completedTicks ? { backgroundColor: leader.barColor } : undefined
                      }
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-4 flex items-center justify-between text-[10px] font-medium">
        <span className="flex items-center gap-3 text-ink/60 dark:text-white/60">
          <span className="flex items-center gap-1">
            <span className="size-2 rounded-full bg-[#10B981]" aria-hidden="true" />
            {t('agents.closed')}
          </span>
          <span className="flex items-center gap-1">
            <span className="size-2 rounded-full bg-black/15 dark:bg-white/20" aria-hidden="true" />
            {t('agents.projected')}
          </span>
        </span>
        <span className="flex items-center gap-2 tabular-nums text-ink/60 dark:text-white/60">
          <span>{t('agents.closedCount')}</span>
          <span>{t('agents.projectedCount')}</span>
        </span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* D. Bottom-left wide: habit tracker (2x1, illustration)             */
/* ------------------------------------------------------------------ */

const HABIT_PINS = [
  { id: 'background', value: '21d', style: { top: '12%', left: '14%' } },
  { id: 'midRight', value: '14d', style: { top: '30%', right: '10%' } },
  { id: 'foreground', value: '30d', style: { bottom: '14%', left: '8%' } },
] as const;

function EcoHomesCard() {
  const t = useTranslations('landingBento.ecoHomes');
  const reduced = useReducedMotion();

  return (
    <article className="relative overflow-hidden rounded-[20px] border border-black/5 bg-white shadow-[0_8px_30px_rgb(0_0_0/0.03)] dark:border-white/10 dark:bg-[#1E1F24]">
      <div className="relative z-10 px-6 pt-8 sm:px-8">
        <span className="inline-flex items-center rounded-full bg-black/5 px-3 py-1 text-[11px] font-semibold uppercase tracking-widest text-ink/60 dark:bg-white/10 dark:text-white/60">
          {t('eyebrow')}
        </span>
        <h3 className="mt-4 text-balance text-2xl font-semibold leading-tight text-ink dark:text-white sm:text-3xl">
          {t('title')}
        </h3>
        <p className="mt-3 max-w-md text-sm leading-relaxed text-ink/60 dark:text-white/60">
          {t('body')}
        </p>
      </div>
      <div className="relative h-56">
        <EcoCommunityArt />
        {HABIT_PINS.map((pin, i) => (
          <motion.span
            key={pin.id}
            className="absolute inline-flex items-center gap-1.5 rounded-full border border-white bg-white/80 py-1 pl-1.5 pr-3 shadow-[0_8px_20px_rgb(0_0_0/0.15)] backdrop-blur-[12px]"
            style={pin.style}
            animate={reduced ? undefined : { y: [0, -4, 0] }}
            transition={{ duration: 4.5 + i, repeat: Infinity, ease: 'easeInOut' }}
          >
            <span className="grid size-5 place-items-center rounded-full bg-sage">
              <Icon name="circle-check" className="size-3 text-ink" aria-hidden="true" />
            </span>
            <span className="text-xs font-semibold tabular-nums text-ink">{pin.value}</span>
          </motion.span>
        ))}
        <div className="absolute inset-x-0 top-0 h-16 bg-[linear-gradient(180deg,rgb(255_255_255/0.95)_0%,rgb(255_255_255/0)_100%)] dark:bg-[linear-gradient(180deg,rgb(30_31_36/0.95)_0%,rgb(30_31_36/0)_100%)]" />
      </div>
    </article>
  );
}

/**
 * Stylized aerial eco-community illustration (replaces the photoreal
 * render): curved pathway, solar-paneled villas, green hills, warm light.
 */
function EcoCommunityArt() {
  return (
    <svg
      viewBox="0 0 300 320"
      preserveAspectRatio="xMidYMax slice"
      className="h-full w-full"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="hill-back" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#A7D7A0" />
          <stop offset="100%" stopColor="#8AC483" />
        </linearGradient>
        <linearGradient id="hill-front" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#95CC8E" />
          <stop offset="100%" stopColor="#6FB868" />
        </linearGradient>
        <linearGradient id="villa-roof" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#E2E8F0" />
        </linearGradient>
        <linearGradient id="warm-light" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FDE2D2" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#FDE2D2" stopOpacity="0" />
        </linearGradient>
        <path
          id="community-path"
          d="M -10 290 C 60 250, 90 200, 160 180 S 260 130, 310 60"
          fill="none"
        />
      </defs>

      {/* Sky / warm glow */}
      <rect width="300" height="320" fill="#EAF3E6" />
      <rect width="300" height="140" fill="url(#warm-light)" />

      {/* Rolling hills */}
      <ellipse cx="70" cy="120" rx="200" ry="90" fill="url(#hill-back)" />
      <ellipse cx="260" cy="100" rx="170" ry="80" fill="url(#hill-back)" opacity="0.9" />
      <ellipse cx="150" cy="240" rx="260" ry="120" fill="url(#hill-front)" />

      {/* Curved pathway */}
      <use href="#community-path" stroke="#F1E7D6" strokeWidth="26" />
      <use href="#community-path" stroke="#E7DAC4" strokeWidth="22" />

      {/* Villas along the path */}
      <g>
        <Villa x={42} y={238} scale={1.15} />
        <Villa x={108} y={204} scale={1} flip />
        <Villa x={196} y={158} scale={1.2} />
        <Villa x={252} y={98} scale={0.9} flip />
      </g>

      {/* Trees */}
      {[
        [24, 180],
        [58, 160],
        [140, 268],
        [180, 250],
        [86, 288],
        [230, 210],
        [276, 160],
        [12, 262],
      ].map(([x, y]) => (
        <g key={`${x}-${y}`}>
          <circle cx={x} cy={y} r="9" fill="#5FA857" />
          <circle cx={x + 7} cy={y + 3} r="6" fill="#4E9447" />
          <circle cx={x - 6} cy={y + 4} r="5" fill="#4E9447" />
        </g>
      ))}

      {/* Solar panels on the foreground villa */}
      <g>
        <rect
          x="168"
          y="176"
          width="26"
          height="4"
          rx="1"
          fill="#2E5EAA"
          opacity="0.85"
          transform="rotate(-14 168 176)"
        />
      </g>
    </svg>
  );
}

function Villa({
  x,
  y,
  scale = 1,
  flip = false,
}: {
  x: number;
  y: number;
  scale?: number;
  flip?: boolean;
}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -scale : scale} ${scale})`}>
      {/* body */}
      <rect
        x="-20"
        y="-16"
        width="40"
        height="20"
        rx="3"
        fill="#FDFDFE"
        stroke="#D7DEE8"
        strokeWidth="1"
      />
      {/* flat solar roof */}
      <rect
        x="-24"
        y="-22"
        width="48"
        height="8"
        rx="3"
        fill="url(#villa-roof)"
        stroke="#CBD5E1"
        strokeWidth="1"
      />
      {/* solar panels */}
      <rect x="-19" y="-20.5" width="14" height="5" rx="1" fill="#3B82F6" opacity="0.75" />
      <rect x="-3" y="-20.5" width="12" height="5" rx="1" fill="#2563EB" opacity="0.75" />
      {/* door + window */}
      <rect x="-6" y="-8" width="9" height="12" rx="1.5" fill="#C7D2FE" />
      <rect x="6" y="-8" width="7" height="7" rx="1.5" fill="#A5B4FC" opacity="0.8" />
    </g>
  );
}
