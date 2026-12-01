'use client';

import { useTranslations } from 'next-intl';

export function Duration({ seconds }: { seconds: number }) {
  const t = useTranslations('analytics.units');
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.round((seconds % 3600) / 60);
  if (hours > 0) return <>{t('hoursMinutes', { hours, minutes })}</>;
  return <>{t('minutes', { minutes })}</>;
}

export function formatPercent(value: number | null, notAvailable: string): string {
  return value === null ? notAvailable : `${Math.round(value * 10) / 10}%`;
}
