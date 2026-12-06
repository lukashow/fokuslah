'use client';

import { useTranslations } from 'next-intl';
import { getPeriodBounds, type Weekday } from '@fokuslah/shared';
import { cn } from '@fokuslah/ui/lib/utils';
import { Skeleton } from '@/components/design/skeleton';
import { useHabitCheckInsQuery } from './hooks';
import { heatmapLevel } from './progress';

function addDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

const LEVEL_CLASSES = [
  'bg-black/5 dark:bg-white/10',
  'bg-emerald-300/70 dark:bg-emerald-200/60',
  'bg-emerald-400/70 dark:bg-emerald-300/70',
  'bg-emerald-500/80 dark:bg-emerald-400/80',
  'bg-emerald-600 dark:bg-emerald-400',
] as const;

function intensityClass(count: number, target: number): string {
  return LEVEL_CLASSES[heatmapLevel(count, target)];
}

/** ~180 days of full week columns, aligned to the user's week start. */
export const STREAK_WALL_WEEKS = 26;

/** FR-TLS-23: streak wall with intensity capped at the daily target. */
export function HabitHeatmap({
  habitId,
  target,
  today,
  weekStartsOn = 'MONDAY',
}: {
  habitId: string;
  target: number;
  today: string;
  weekStartsOn?: Weekday;
}) {
  const t = useTranslations('habits.heatmap');
  const { startDate, endDate } = getPeriodBounds('WEEKLY', today, weekStartsOn);
  const from = addDays(startDate, -(STREAK_WALL_WEEKS - 1) * 7);
  const to = endDate;
  const checkIns = useHabitCheckInsQuery(habitId, from, to);
  const counts = new Map<string, number>();
  for (const checkIn of checkIns.data ?? []) {
    counts.set(checkIn.localDate, (counts.get(checkIn.localDate) ?? 0) + 1);
  }
  const cells = Array.from({ length: STREAK_WALL_WEEKS * 7 }, (_, index) => addDays(from, index));

  if (checkIns.isLoading) {
    return (
      <div role="status" aria-label={t('loading')} className="flex flex-wrap gap-1">
        {Array.from({ length: 26 }, (_, index) => (
          <Skeleton key={index} className="size-4" />
        ))}
        <span className="sr-only">{t('loading')}</span>
      </div>
    );
  }
  if (checkIns.isError)
    return (
      <p role="alert" className="text-xs text-red-600 dark:text-red-400">
        {t('error')}
      </p>
    );

  return (
    <div className="flex flex-col gap-2 items-center">
      <div
        role="img"
        aria-label={t('label')}
        data-testid={`habit-heatmap-${habitId}`}
        className="design-scrollbar grid grid-flow-col grid-rows-7 gap-1 overflow-x-auto pb-1 w-fit"
      >
        {cells.map((date) => (
          <span
            key={date}
            title={t('day', { date, count: counts.get(date) ?? 0 })}
            className={cn(
              'size-2.5 rounded-[3px] sm:size-3',
              intensityClass(counts.get(date) ?? 0, target),
            )}
          />
        ))}
      </div>
      <div className="flex items-center justify-end gap-1.5 text-[10px] text-muted-foreground">
        <span>{t('less')}</span>
        {[0, 1, 2, 3, 4].map((level) => (
          <span
            key={level}
            className={cn(
              'size-2.5 rounded-[3px] sm:size-3',
              intensityClass(level === 0 ? 0 : Math.ceil((target * level) / 4), target),
            )}
          />
        ))}
        <span>{t('more')}</span>
      </div>
    </div>
  );
}
