import { getPeriodBounds, type Weekday } from '@fokuslah/shared';

/** BR-TLS-10: heatmap intensity is capped at the daily target (levels 0–4). */
export function heatmapLevel(count: number, target: number): 0 | 1 | 2 | 3 | 4 {
  if (count <= 0) return 0;
  const ratio = Math.min(1, count / Math.max(1, target));
  if (ratio >= 1) return 4;
  if (ratio >= 0.66) return 3;
  if (ratio >= 0.33) return 2;
  return 1;
}

/** Sum check-ins that fall in the week containing `today` (BR-TLS-04). */
export function currentWeekCount(
  checkIns: readonly { localDate: string; count: number }[],
  today: string,
  weekStartsOn: Weekday,
): number {
  const start = getPeriodBounds('WEEKLY', today, weekStartsOn).startDate;
  return checkIns
    .filter((day) => day.localDate >= start && day.localDate <= today)
    .reduce((total, day) => total + day.count, 0);
}
