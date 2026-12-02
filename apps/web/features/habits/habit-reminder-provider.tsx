'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { nextHabitReminderMinute } from '@fokuslah/shared';
import { Icon } from '@fokuslah/ui';
import { PillButton } from '@/components/design';
import { usePreferencesQuery } from '@/features/users';
import { useAuthStore } from '@/providers/auth-provider';
import { playHabitChime } from './habit-chime';
import { useAddHabitCheckInMutation, useHabitsQuery } from './hooks';

interface Reminder {
  habitId: string;
  name: string;
}

function localMinute(timeZone: string, now: Date): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  return value('hour') * 60 + value('minute');
}

function localDate(timeZone: string, now: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** BR-TLS-12: exactly one tab owns reminders, re-elected when the leader closes. */
function useLeaderTab(enabled: boolean): boolean {
  const [leader, setLeader] = useState(false);
  useEffect(() => {
    if (!enabled) {
      setLeader(false);
      return;
    }
    if (typeof BroadcastChannel === 'undefined') {
      setLeader(true);
      return;
    }
    const channel = new BroadcastChannel('fokuslah-habits');
    const tabId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    let isLeader = false;
    let lastLeaderPing = 0;
    let closed = false;

    const adopt = (value: boolean) => {
      isLeader = value;
      setLeader(value);
    };
    const claim = () => {
      if (closed) return;
      adopt(true);
      channel.postMessage({ type: 'leader', id: tabId });
      channel.postMessage({ type: 'leader-ping', id: tabId });
    };
    channel.onmessage = (event: MessageEvent<{ type?: string; id?: string }>) => {
      const message = event.data;
      if (!message || message.id === tabId) return;
      if (message.type === 'probe' && isLeader) {
        channel.postMessage({ type: 'leader', id: tabId });
      } else if (message.type === 'leader') {
        lastLeaderPing = Date.now();
        adopt(false);
      } else if (message.type === 'leader-ping') {
        lastLeaderPing = Date.now();
        // Deterministic tie-break if two tabs claimed at the same time.
        if (isLeader && message.id && message.id < tabId) adopt(false);
      }
    };
    channel.postMessage({ type: 'probe', id: tabId });
    const election = window.setTimeout(() => {
      if (!isLeader && Date.now() - lastLeaderPing > 300) claim();
    }, 250);
    const heartbeat = window.setInterval(() => {
      if (isLeader) {
        channel.postMessage({ type: 'leader-ping', id: tabId });
      } else if (lastLeaderPing > 0 && Date.now() - lastLeaderPing > 12_000) {
        claim();
      }
    }, 5_000);

    return () => {
      closed = true;
      window.clearTimeout(election);
      window.clearInterval(heartbeat);
      channel.close();
    };
  }, [enabled]);
  return leader;
}

export function HabitReminderProvider({ children }: { children: ReactNode }) {
  const t = useTranslations('habits.reminders');
  const token = useAuthStore(({ session }) => session?.accessToken);
  const preferences = usePreferencesQuery();
  const habits = useHabitsQuery();
  const addCheckIn = useAddHabitCheckInMutation();
  const leader = useLeaderTab(Boolean(token));
  const [reminder, setReminder] = useState<Reminder | null>(null);
  const fired = useRef(new Set<string>());
  const timezone = preferences.data?.timezone ?? 'UTC';

  const dismiss = useCallback(() => setReminder(null), []);

  // Followers also track fired occurrences so a new leader does not repeat a
  // reminder that another tab already delivered (BR-TLS-12).
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const channel = new BroadcastChannel('fokuslah-habits');
    channel.addEventListener('message', (event: MessageEvent<{ type?: string; key?: string }>) => {
      if (event.data?.type === 'fired' && event.data.key) fired.current.add(event.data.key);
    });
    return () => channel.close();
  }, []);

  useEffect(() => {
    if (!reminder) return;
    const timer = window.setTimeout(() => setReminder(null), 10_000);
    return () => window.clearTimeout(timer);
  }, [reminder]);

  useEffect(() => {
    if (!leader || !habits.data) return;
    const channel =
      typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('fokuslah-habits');
    const tick = () => {
      // BR-TLS-09: never deliver over a confirmed-violation overlay. The
      // attribute is provided by the monitoring overlay when it is present.
      if (document.querySelector('[data-confirmed-violation="true"]')) return;
      const now = new Date();
      const minute = localMinute(timezone, now);
      const today = localDate(timezone, now);
      for (const habit of habits.data) {
        if (habit.archivedAt) continue;
        const next = nextHabitReminderMinute(habit, {
          fromMinute: minute,
          checkInsToday: habit.today.count,
        });
        if (next !== minute) continue;
        const key = `${habit.id}:${today}:${minute}`;
        if (fired.current.has(key)) continue;
        fired.current.add(key);
        channel?.postMessage({ type: 'fired', key });
        setReminder({ habitId: habit.id, name: habit.name });
        playHabitChime();
        if (
          typeof Notification !== 'undefined' &&
          Notification.permission === 'granted' &&
          document.hidden
        ) {
          new Notification(t('title'), { body: t('body', { name: habit.name }) });
        }
        break;
      }
    };
    tick();
    const timer = window.setInterval(tick, 30_000);
    return () => {
      window.clearInterval(timer);
      channel?.close();
    };
  }, [leader, habits.data, timezone, t]);

  return (
    <>
      {children}
      {reminder ? (
        <div
          role="status"
          aria-live="polite"
          data-testid="habit-reminder"
          className="fixed bottom-5 right-5 z-50 flex max-w-xs flex-col gap-3 rounded-tile border border-black/10 bg-white p-4 shadow-xl dark:border-white/15 dark:bg-[#1d1e24]"
        >
          <div className="flex items-start gap-2">
            <Icon name="flame" className="mt-0.5 size-4 text-ink dark:text-white" />
            <div>
              <p className="text-sm font-semibold text-ink dark:text-white">{t('title')}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {t('body', { name: reminder.name })}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <PillButton
              size="sm"
              onClick={() => {
                addCheckIn.mutate({ id: reminder.habitId }, { onSettled: dismiss });
              }}
              disabled={addCheckIn.isPending}
            >
              {t('action')}
            </PillButton>
            <button type="button" className="text-xs text-muted-foreground" onClick={dismiss}>
              {t('dismiss')}
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
