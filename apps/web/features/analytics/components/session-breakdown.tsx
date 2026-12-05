'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { cn } from '@fokuslah/ui/lib/utils';

/**
 * Segmented tick-bar breakdown (dashboard "Last session" card, CR-UI):
 * each category renders a proportional column of crisp vertical pill
 * ticks with a colored stem and its time + share below. Layout follows
 * the supplied Activity Summary reference; colors and content are the
 * app's own.
 */

interface TickSegment {
  /** Stable key, also the i18n label key under `dashboard.last.legs`. */
  key: 'focus' | 'breaks' | 'distractions';
  /** Proportional width in percent (0–100). */
  pct: number;
  /** Tailwind color token for ticks and stem. */
  color: string;
  /** Hours/minutes label, e.g. "1h 05m". */
  time: string;
}

/**
 * Vertical pill ticks: one tick per ~6.6px of width (2.6px pill + ~4px gap)
 * so the cadence stays crisp at any container width, like the reference.
 */
function Ticks({ color }: { color: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [count, setCount] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const width = el.getBoundingClientRect().width;
      setCount(Math.max(4, Math.floor(width / 6.6)));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="flex h-3.5 w-full items-center justify-between overflow-hidden"
    >
      {Array.from({ length: count }, (_, index) => (
        <span key={index} className={cn('h-[13px] w-[2.6px] shrink-0 rounded-full', color)} />
      ))}
    </div>
  );
}

export function SessionBreakdown({ segments }: { segments: TickSegment[] }) {
  const t = useTranslations('dashboard.last');
  const visible = segments.filter((segment) => segment.pct > 0);
  const total = visible.reduce((sum, segment) => sum + segment.pct, 0);
  const legs =
    total > 0 ? visible.map((segment) => ({ ...segment, pct: (segment.pct / total) * 100 })) : [];

  return (
    <div className="select-none">
      {/* Category legend */}
      <div className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-2">
        {legs.map((leg) => (
          <div key={leg.key} className="flex items-center gap-2">
            <span className={cn('inline-block size-[11px] rounded-[3px]', leg.color)} />
            <span className="text-[13px] font-medium uppercase tracking-wide text-muted-foreground">
              {t(`legs.${leg.key}`)}
            </span>
          </div>
        ))}
      </div>

      {/* Segmented tick bar with stems + metrics */}
      <div className="flex w-full items-start gap-[5px]">
        {legs.map((leg) => (
          <div key={leg.key} className="flex min-w-0 flex-col" style={{ width: `${leg.pct}%` }}>
            <Ticks color={leg.color} />
            <div className="mt-0.5 flex items-stretch">
              <div className={cn('-mt-1 h-16 w-[2.5px] shrink-0 rounded-b-full', leg.color)} />
              <div className="truncate pl-2.5 pt-2.5 leading-tight">
                <div className="text-[15px] font-medium tracking-tight text-ink dark:text-white">
                  {leg.time}
                </div>
                <div className="mt-1 text-sm text-muted-foreground">{Math.round(leg.pct)}%</div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export type { TickSegment };
