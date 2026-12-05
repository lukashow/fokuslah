'use client';

import { useTranslations } from 'next-intl';
import type { AvailabilityWindowInput } from '@fokuslah/schemas';

export type SavedWindow = Pick<AvailabilityWindowInput, 'weekday' | 'startTime' | 'endTime'>;

export function SavedSchedule({ windows }: { windows: readonly SavedWindow[] }) {
  const t = useTranslations('onboarding.schedule');
  if (!windows.length) return <p className="text-sm text-muted-foreground">{t('noSaved')}</p>;
  return (
    <ul className="grid gap-2 text-sm" aria-label={t('savedLabel')}>
      {windows.map(({ weekday, startTime, endTime }) => (
        <li
          key={[weekday, startTime, endTime].join('-')}
          className="flex flex-wrap justify-between gap-2 rounded-control border border-border px-3 py-2"
        >
          <span>{t(`daysLong.${weekday}`)}</span>
          <span className="tabular-nums text-muted-foreground">
            {t('customWindow', { start: startTime, end: endTime })}
          </span>
        </li>
      ))}
    </ul>
  );
}
