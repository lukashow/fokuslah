import { getPeriodBounds, type Weekday } from '@fokuslah/shared';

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
