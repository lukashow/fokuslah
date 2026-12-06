'use client';

import { useMemo } from 'react';
import { Calendar } from 'react-big-calendar';
import type { Components } from 'react-big-calendar';
import { useTranslations } from 'next-intl';
import { WEEKDAYS, type Weekday } from '@fokuslah/shared';
import { Skeleton, Surface } from '@/components/design';
import { usePreferencesQuery } from '@/features/users';
import type { AvailabilityWindowLike } from './availability';
import { addLocalDays, instantFromLocal, localDateIn, splitAcrossDays, weekStartOf } from './dates';
import { useCalendarViewQuery } from './hooks';
import {
  calendarLocalizerFor,
  hourLabel,
  segmentClass,
  segmentToDateRange,
  type CalendarSegment,
  type SegmentKind,
} from './localizer';
import { SegmentEventContent, type RendererLabels } from './renderers';

const WEEK_START_INDEX: Record<Weekday, number> = {
  SUNDAY: 0,
  MONDAY: 1,
  TUESDAY: 2,
  WEDNESDAY: 3,
  THURSDAY: 4,
  FRIDAY: 5,
  SATURDAY: 6,
};

const KIND_LABEL: Record<SegmentKind, string> = {
  availability: 'availability',
  fixed: 'fixed',
  event: 'event',
  flexible: 'flexible',
  taskBlock: 'taskBlock',
};

interface PreviewEvent extends CalendarSegment {
  start: Date;
  end: Date;
}

function wallDate(localDate: string): Date {
  const [year, month, day] = localDate.split('-').map(Number);
  return new Date(year, month - 1, day, 0, 0, 0, 0);
}

function wallTime(hour: number, minute: number): Date {
  return new Date(2000, 0, 1, hour, minute, 0, 0);
}

function minutesOf(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

function weekdayOf(localDate: string): Weekday {
  const [year, month, day] = localDate.split('-').map(Number);
  return WEEKDAYS[(new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7];
}

/**
 * Compact week preview beside the availability editor (CR-UI): the same
 * react-big-calendar week surface as the calendar page, fed by the live
 * availability drafts (so edits show immediately) plus the saved fixed,
 * flexible and task-block occurrences for the current week.
 */
export function WeeklyPreview({ windows }: { windows: readonly AvailabilityWindowLike[] }) {
  const t = useTranslations('calendar');
  const tSetup = useTranslations('calendarSetup');
  const preferences = usePreferencesQuery();
  const timeZone = preferences.data?.timezone ?? 'UTC';
  const weekStartsOn = (preferences.data?.weekStartsOn ?? 'MONDAY') as Weekday;
  const today = localDateIn(timeZone, new Date());
  const weekStart = weekStartOf(today, weekStartsOn);
  const days = useMemo(
    () => Array.from({ length: 7 }, (_, offset) => addLocalDays(weekStart, offset)),
    [weekStart],
  );
  const from = days[0];
  const to = days[days.length - 1];
  const query = useCalendarViewQuery(from, to);

  const labels: RendererLabels = {
    legend: (kind) => t(`legend.${KIND_LABEL[kind]}`),
    block: (segment) => t(`legend.${KIND_LABEL[segment.kind]}`),
    auto: t('badges.auto'),
    conflict: t('badges.conflict'),
    outside: t('badges.outside'),
    unplaced: t('badges.unplaced'),
  };

  /** Availability shading from the in-progress drafts. */
  const background = useMemo<PreviewEvent[]>(() => {
    const result: PreviewEvent[] = [];
    if (windows.length === 0) {
      // BR-CAL-02: no saved windows means the default 08:00–22:00 applies.
      for (const [index, item] of (query.data?.availability ?? []).entries()) {
        for (const piece of splitAcrossDays(item.startsAt, item.endsAt, timeZone)) {
          if (!days.includes(piece.date)) continue;
          const { start, end } = segmentToDateRange(piece);
          result.push({
            id: `default-${index}:${piece.date}`,
            kind: 'availability',
            title: t('legend.availability'),
            ...piece,
            isPreferred: item.isPreferred,
            isDefault: item.isDefault,
            start,
            end,
          });
        }
      }
      return result;
    }
    for (const [index, window] of windows.entries()) {
      for (const date of days) {
        if (weekdayOf(date) !== window.weekday) continue;
        const startMinutes = minutesOf(window.startTime);
        const endMinutes = minutesOf(window.endTime);
        const endDate = endMinutes > startMinutes ? date : addLocalDays(date, 1);
        const startsAt = instantFromLocal(date, startMinutes, timeZone).toISOString();
        const endsAt = instantFromLocal(endDate, endMinutes, timeZone).toISOString();
        for (const piece of splitAcrossDays(startsAt, endsAt, timeZone)) {
          if (!days.includes(piece.date)) continue;
          const { start, end } = segmentToDateRange(piece);
          result.push({
            id: `draft-${index}:${piece.date}`,
            kind: 'availability',
            title: t('legend.availability'),
            ...piece,
            start,
            end,
          });
        }
      }
    }
    return result;
  }, [windows, days, timeZone, t, query.data]);

  /** Fixed commitments and flexible windows for the week. */
  const events = useMemo<PreviewEvent[]>(() => {
    if (!query.data) return [];
    const result: PreviewEvent[] = [];
    const push = (
      id: string,
      kind: SegmentKind,
      title: string,
      startsAt: string,
      endsAt: string,
      extra: Partial<CalendarSegment> = {},
    ) => {
      for (const piece of splitAcrossDays(startsAt, endsAt, timeZone)) {
        if (!days.includes(piece.date)) continue;
        const { start, end } = segmentToDateRange(piece);
        result.push({ id: `${id}:${piece.date}`, kind, title, ...piece, ...extra, start, end });
      }
    };
    for (const item of query.data.fixed) {
      push(`fixed:${item.id}`, 'fixed', item.title, item.startsAt, item.endsAt);
    }
    for (const item of query.data.flexible) {
      if (!item.startsAt || !item.endsAt) continue;
      push(`flexible:${item.id}`, 'flexible', item.title, item.startsAt, item.endsAt, {
        placedBy: item.placedBy ?? undefined,
        hasConflict: item.hasConflict,
        warning: item.warning,
      });
    }
    return result;
  }, [query.data, days, timeZone]);

  const eventPropGetter = (event: PreviewEvent) => ({
    className: segmentClass(event.kind, event.isPreferred),
  });

  const components = {
    event: (props: { event: PreviewEvent }) => {
      // Availability is pure shading: its title and RBC's time label would
      // overlap the fixed and flexible blocks layered on top.
      if (props.event.kind === 'availability') return null;
      return <SegmentEventContent segment={props.event} labels={labels} compact />;
    },
  } as unknown as Components<PreviewEvent>;

  return (
    <Surface className="flex h-full min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-normal text-ink dark:text-white">{tSetup('preview.title')}</h2>
        <div className="flex flex-wrap items-center gap-3 text-[10px] text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <span className="size-2 rounded-full bg-sage" /> {t('legend.availability')}
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="size-2 rounded-full bg-lavender" /> {t('legend.fixed')}
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="size-2 rounded-full bg-violet-400" /> {t('legend.flexible')}
          </span>
        </div>
      </div>

      {query.isLoading ? (
        <div role="status" aria-label={t('loading')}>
          <Skeleton className="h-[420px] w-full" />
          <span className="sr-only">{t('loading')}</span>
        </div>
      ) : query.isError ? (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {t('error')}
        </p>
      ) : (
        <div className="calendar-preview min-w-0">
          <Calendar<PreviewEvent>
            localizer={calendarLocalizerFor(WEEK_START_INDEX[weekStartsOn])}
            events={events}
            backgroundEvents={background}
            view="week"
            date={wallDate(weekStart)}
            startAccessor="start"
            endAccessor="end"
            toolbar={false}
            selectable={false}
            step={30}
            timeslots={2}
            min={wallTime(0, 0)}
            max={wallTime(23, 59)}
            scrollToTime={wallTime(8, 0)}
            views={['week']}
            components={components}
            eventPropGetter={eventPropGetter}
            formats={{ timeGutterFormat: (value: Date) => hourLabel(value) }}
            messages={{ showMore: (target: number) => t('showMore', { count: target }) }}
          />
        </div>
      )}
    </Surface>
  );
}
