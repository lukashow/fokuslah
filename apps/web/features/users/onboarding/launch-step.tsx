'use client';

import { useTranslations } from 'next-intl';
import type { Weekday } from '@fokuslah/shared';
import { Icon } from '@fokuslah/ui';
import { Badge } from '@/components/design';
import { describeDays, rankForMinutes, type TimeWindowKey } from './types';

export function LaunchStep({
  name,
  dailyMinutes,
  days,
  windows,
  startTime,
  endTime,
}: {
  name: string;
  dailyMinutes: number;
  days: Weekday[];
  windows: TimeWindowKey[];
  startTime: string;
  endTime: string;
}) {
  const t = useTranslations('onboarding.launch');
  const tSchedule = useTranslations('onboarding.schedule');
  const rank = rankForMinutes(dailyMinutes);
  const preset = describeDays(days);
  const daysSummary =
    preset === 'CUSTOM'
      ? days.map((day) => tSchedule(`dayShort.${day}`)).join(', ')
      : tSchedule(`presets.${preset}`);
  const windowSummary =
    windows.length === 0
      ? tSchedule('pickWindow')
      : windows
          .map((key) =>
            key === 'CUSTOM' ? `${startTime}–${endTime}` : tSchedule(`windows.${key}.label`),
          )
          .join(', ');
  const first = name.trim().split(/\s+/)[0] ?? '';

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          {t('eyebrow')}
        </p>
        <h1 className="mt-2 text-3xl font-normal leading-tight tracking-tight text-ink dark:text-white sm:text-[34px]">
          {first ? t('titleNamed', { name: first }) : t('title')}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{t('subtitle')}</p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="sage" className="gap-1.5 px-3 py-1 text-xs">
          <Icon name="chart-line" className="size-3.5" />
          {t(`rank.${rank}`)}
        </Badge>
        <Badge variant="lavender" className="gap-1.5 px-3 py-1 text-xs">
          <Icon name="calendar-week" className="size-3.5" />
          {daysSummary}
        </Badge>
        <Badge variant="sky" className="gap-1.5 px-3 py-1 text-xs">
          <Icon name="clock" className="size-3.5" />
          {windowSummary}
        </Badge>
        <Badge variant="neutral" className="gap-1.5 px-3 py-1 text-xs tabular-nums">
          {t('daily', { minutes: dailyMinutes })}
        </Badge>
      </div>

      <ul className="flex flex-col gap-2 text-sm">
        {(['saved', 'tour', 'home'] as const).map((item) => (
          <li key={item} className="flex items-start gap-2 text-muted-foreground">
            <Icon name="circle-check" className="mt-0.5 size-4 shrink-0 text-emerald-600" />
            {t(`checklist.${item}`)}
          </li>
        ))}
      </ul>
    </div>
  );
}
