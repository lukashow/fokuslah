'use client';

import { useTranslations } from 'next-intl';
import { isHabitDue } from '@fokuslah/shared';
import type { FocusSessionState } from '@fokuslah/schemas';
import { Icon } from '@fokuslah/ui';
import { Badge, PillButton } from '@/components/design';
import { usePreferencesQuery } from '@/features/users';
import { useAddHabitCheckInMutation, useHabitsQuery } from './hooks';

function localParts(instant: string, timeZone: string): { date: string; minute: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(instant));
  const value = (type: string) => parts.find((part) => part.type === type)?.value ?? '00';
  return {
    date: `${value('year')}-${value('month')}-${value('day')}`,
    minute: Number(value('hour')) * 60 + Number(value('minute')),
  };
}

/** FR-TLS-24: only habits due in the current phase appear in the active session. */
export function SessionHabits({ session, nowMs }: { session: FocusSessionState; nowMs: number }) {
  const t = useTranslations('focus.session.habits');
  const preferences = usePreferencesQuery();
  const timezone = preferences.data?.timezone ?? 'UTC';
  const habits = useHabitsQuery();
  const add = useAddHabitCheckInMutation();
  const now = localParts(new Date(nowMs).toISOString(), timezone);
  const phaseStart = localParts(session.phaseStartedAt, timezone).minute;
  const phaseEnd = phaseStart + Math.ceil(session.phasePlannedSeconds / 60);
  const due = (habits.data ?? []).filter((habit) =>
    isHabitDue(habit, {
      checkInsToday: habit.today.count,
      nowMinute: now.minute,
      phaseStartMinute: phaseStart,
      phaseEndMinute: phaseEnd,
    }),
  );

  if (session.status !== 'ACTIVE' || session.runState !== 'RUNNING' || due.length === 0)
    return null;

  return (
    <aside aria-label={t('title')} className="w-full lg:w-80" data-testid="session-habits">
      <div className="flex flex-col gap-3 rounded-tile border border-black/10 p-3 dark:border-white/10">
        <h2 className="text-sm font-semibold text-ink dark:text-white">{t('title')}</h2>
        <ul className="flex flex-col gap-2">
          {due.map((habit) => (
            <li key={habit.id} className="flex items-center gap-2">
              <Icon name={habit.icon} className="size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate text-sm text-ink dark:text-white">
                {habit.name}
              </span>
              <Badge variant="lavender">
                {habit.today.count}/{habit.dailyTarget}
              </Badge>
              <PillButton
                size="sm"
                onClick={() => add.mutate({ id: habit.id })}
                disabled={add.isPending}
                aria-label={t('check', { name: habit.name })}
              >
                <Icon name="check" className="size-3.5" />
              </PillButton>
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}
