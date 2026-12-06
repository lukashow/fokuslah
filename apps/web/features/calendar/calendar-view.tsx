'use client';

import { useEffect, useMemo, useState, type DragEvent, type ReactNode } from 'react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Calendar } from 'react-big-calendar';
import withDragAndDrop from 'react-big-calendar/lib/addons/dragAndDrop';
import 'react-big-calendar/lib/addons/dragAndDrop/styles.css';
import type { Components, View } from 'react-big-calendar';
import type { CalendarView } from '@fokuslah/schemas';
import { APP_ROUTES, type Weekday } from '@fokuslah/shared';
import { cn } from '@fokuslah/ui/lib/utils';
import { Badge, PillButton, PillLink, Surface, Skeleton } from '@/components/design';
import { DashboardZones, SkeletonHandoff, Zone } from '@/components/motion/dashboard-motion';
import { useTasksQuery } from '@/features/tasks';
import { usePreferencesQuery } from '@/features/users';
import { useRouter } from '@/i18n/navigation';
import {
  useCalendarViewQuery,
  useCreateTaskBlockMutation,
  useFlexibleBlocksQuery,
  usePlaceFlexibleMutation,
  useUpdateTaskBlockMutation,
} from './hooks';
import {
  addLocalDays,
  addMonths,
  endOfMonth,
  instantFromLocal,
  localDateIn,
  monthGrid,
  splitAcrossDays,
  startOfMonth,
  weekStartOf,
} from './dates';
import { TaskDetailsPanel } from './task-details-panel';
import {
  calendarLocalizerFor,
  dateRangeToWall,
  hourLabel,
  segmentClass,
  segmentToDateRange,
  type CalendarSegment,
  type SegmentKind,
} from './localizer';
import { SegmentEventContent, type RendererLabels } from './renderers';

type CalendarViewMode = 'day' | 'week' | 'month';
const VIEWS: CalendarViewMode[] = ['day', 'week', 'month'];

const KIND_LABEL: Record<SegmentKind, string> = {
  availability: 'availability',
  fixed: 'fixed',
  event: 'event',
  flexible: 'flexible',
  taskBlock: 'taskBlock',
};

/** date-fns week start index from the user's weekday preference. */
const WEEK_START_INDEX: Record<Weekday, number> = {
  SUNDAY: 0,
  MONDAY: 1,
  TUESDAY: 2,
  WEDNESDAY: 3,
  THURSDAY: 4,
  FRIDAY: 5,
  SATURDAY: 6,
};

/** Segment plus RBC Date objects (wall times in the account timezone). */
interface CalendarEvent extends CalendarSegment {
  start: Date;
  end: Date;
}

interface DragTask {
  id: string;
  title: string;
  dueDate?: string | null;
  estimatedMinutes?: number | null;
}

type FlexibleOccurrence = CalendarView['flexible'][number];
type PendingDrag =
  | { type: 'task'; task: DragTask }
  | { type: 'flexible'; occurrence: FlexibleOccurrence; durationMinutes: number };

const DragAndDropCalendar = withDragAndDrop<CalendarEvent>(Calendar);

/** Default drag length per BR-CAL-04 / CR-0016: clamp 25–120, snap to 15. */
function dragDurationMinutes(estimated: number | null | undefined): number {
  const requested = Math.min(120, Math.max(25, estimated ?? 50));
  return Math.round(requested / 15) * 15;
}

function minutesOf(date: Date): number {
  return date.getHours() * 60 + date.getMinutes();
}

function wallDate(localDate: string): Date {
  const [year, month, day] = localDate.split('-').map(Number);
  return new Date(year, month - 1, day, 0, 0, 0, 0);
}

function wallIso(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;
}

function wallTime(hour: number, minute: number): Date {
  return new Date(2000, 0, 1, hour, minute, 0, 0);
}

function wallTimeLabel(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}

function snap(minutes: number): number {
  return Math.round(minutes / 15) * 15;
}

/**
 * RBC day-column wrapper that keeps the `calendar-day-YYYY-MM-DD`
 * testid (used by the e2e drag-to-plan flow) on each rendered column.
 */
function DayColumnTestid({
  children,
  className,
  style,
  date,
  innerRef,
}: {
  children: ReactNode;
  className?: string;
  style?: React.CSSProperties;
  date: Date;
  innerRef?: (node: HTMLDivElement | null) => void;
}) {
  return (
    <div
      ref={innerRef}
      data-testid={`calendar-day-${wallIso(date)}`}
      className={className}
      style={style}
    >
      {children}
    </div>
  );
}

function TaskChip({ task, onPick }: { task: DragTask; onPick: (task: DragTask) => void }) {
  return (
    <button
      type="button"
      data-testid={`calendar-task-${task.id}`}
      draggable
      onDragStart={(event: DragEvent<HTMLButtonElement>) => {
        // RBC's external-drop addon reads dataTransfer during dragover,
        // so keep the payload minimal and mirror the task in state.
        event.dataTransfer.setData('text/plain', `task:${task.id}`);
        event.dataTransfer.effectAllowed = 'move';
        onPick(task);
      }}
      className="w-full cursor-grab rounded-lg border border-black/5 bg-white/80 px-3 py-2 text-left text-xs font-medium text-ink shadow-sm active:cursor-grabbing dark:border-white/10 dark:bg-white/10 dark:text-white"
    >
      {task.title}
    </button>
  );
}

function FlexibleChip({
  occurrence,
  total,
  weekLabel,
  onPick,
}: {
  occurrence: FlexibleOccurrence;
  total: number;
  weekLabel: string;
  onPick: (occurrence: FlexibleOccurrence) => void;
}) {
  return (
    <button
      type="button"
      data-testid={`calendar-flexible-${occurrence.id}`}
      draggable
      onDragStart={(event: DragEvent<HTMLButtonElement>) => {
        event.dataTransfer.setData('text/plain', `flexible:${occurrence.id}`);
        event.dataTransfer.effectAllowed = 'move';
        onPick(occurrence);
      }}
      className="w-full cursor-grab rounded-lg border border-dashed border-violet-400 bg-white/80 px-3 py-2 text-left text-xs font-medium text-ink shadow-sm active:cursor-grabbing dark:border-violet-400/60 dark:bg-white/10 dark:text-white"
    >
      <span className="flex items-center justify-between gap-2">
        <span className="truncate">{occurrence.title}</span>
        <span className="shrink-0 text-[10px] font-normal text-muted-foreground">
          {occurrence.occurrence}/{total}
        </span>
      </span>
      <span className="mt-0.5 block text-[10px] font-normal text-muted-foreground">
        {weekLabel}
      </span>
    </button>
  );
}

/** Grouping for the side-panel task list: by due date, undated last. */
function groupTasksByDeadline(tasks: DragTask[]): { dueDate: string | null; tasks: DragTask[] }[] {
  const byDate = new Map<string, DragTask[]>();
  const undated: DragTask[] = [];
  for (const task of tasks) {
    if (!task.dueDate) {
      undated.push(task);
    } else {
      const list = byDate.get(task.dueDate) ?? [];
      list.push(task);
      byDate.set(task.dueDate, list);
    }
  }
  const groups: { dueDate: string | null; tasks: DragTask[] }[] = [...byDate.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([dueDate, group]) => ({ dueDate, tasks: group }));
  if (undated.length > 0) groups.push({ dueDate: null, tasks: undated });
  return groups;
}

/** Compact human label for a deadline date in the task's own timezone. */
function deadlineLabel(dueDate: string): string {
  const [year, month, day] = dueDate.split('-').map(Number);
  return new Intl.DateTimeFormat(undefined, {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    ...(year !== new Date().getFullYear() ? { year: 'numeric' as const } : {}),
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

export function CalendarView() {
  const t = useTranslations('calendar');
  const router = useRouter();
  const searchParams = useSearchParams();
  const preferences = usePreferencesQuery();
  const timeZone = preferences.data?.timezone ?? 'UTC';
  const weekStartsOn = (preferences.data?.weekStartsOn ?? 'MONDAY') as Weekday;
  const today = localDateIn(timeZone, new Date());
  const rawView = searchParams.get('view');
  const view: CalendarViewMode = VIEWS.includes(rawView as CalendarViewMode)
    ? (rawView as CalendarViewMode)
    : 'week';
  const date = searchParams.get('date') ?? today;

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pendingDrag, setPendingDrag] = useState<PendingDrag | null>(null);
  const [extraPeriods, setExtraPeriods] = useState(0);
  const [showOverdue, setShowOverdue] = useState(false);

  /**
   * Placeholder event for RBC's external-drag preview. RBC sizes the drag
   * preview from the event's start/end (zero duration reads as a full day),
   * so it carries the task's default duration; `onDropFromOutside` reads
   * the real task from state and snaps the final start to the grid.
   */
  const externalDragPreview = useMemo<CalendarEvent>(() => {
    const duration =
      pendingDrag?.type === 'flexible'
        ? pendingDrag.durationMinutes
        : dragDurationMinutes(
            pendingDrag?.type === 'task' ? pendingDrag.task.estimatedMinutes : undefined,
          );
    const title =
      pendingDrag?.type === 'task'
        ? pendingDrag.task.title
        : pendingDrag?.type === 'flexible'
          ? pendingDrag.occurrence.title
          : '';
    return {
      id: 'external-item',
      kind: pendingDrag?.type === 'flexible' ? 'flexible' : 'taskBlock',
      title,
      date: '',
      startMinutes: 0,
      endMinutes: duration,
      start: new Date(2000, 0, 1, 0, 0),
      end: new Date(2000, 0, 1, 0, duration),
    };
  }, [pendingDrag]);

  const days = useMemo(() => {
    if (view === 'day') return [date];
    if (view === 'month') return monthGrid(date, weekStartsOn);
    const start = weekStartOf(date, weekStartsOn);
    return Array.from({ length: 7 }, (_, offset) => addLocalDays(start, offset));
  }, [view, date, weekStartsOn]);
  const from = days[0];
  const to = days[days.length - 1];

  const query = useCalendarViewQuery(from, to);
  const tasks = useTasksQuery({});
  const flexibleBlocks = useFlexibleBlocksQuery();
  const createBlock = useCreateTaskBlockMutation();
  const updateBlock = useUpdateTaskBlockMutation();
  const placeFlexible = usePlaceFlexibleMutation();

  useEffect(() => {
    setExtraPeriods(0);
    setShowOverdue(false);
  }, [view, date]);

  const labels: RendererLabels = {
    legend: (kind) => t(`legend.${KIND_LABEL[kind]}`),
    block: (segment) =>
      `${t(`legend.${KIND_LABEL[segment.kind]}`)}: ${segment.title}, ${segment.date} ${wallTimeLabel(
        segment.startMinutes,
      )}`,
    auto: t('badges.auto'),
    conflict: t('badges.conflict'),
    outside: t('badges.outside'),
    unplaced: t('badges.unplaced'),
  };

  /** Fixed blocks, events, flexible placements and task blocks. */
  const interactive = useMemo<CalendarEvent[]>(() => {
    if (!query.data) return [];
    const result: CalendarEvent[] = [];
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
    for (const item of query.data.events) {
      if (!item.endsAt) continue;
      push(`event:${item.id}`, 'event', item.title, item.startsAt, item.endsAt);
    }
    for (const item of query.data.flexible) {
      if (!item.startsAt || !item.endsAt) continue;
      push(`flexible:${item.id}`, 'flexible', item.title, item.startsAt, item.endsAt, {
        placedBy: item.placedBy ?? undefined,
        hasConflict: item.hasConflict,
        warning: item.warning,
      });
    }
    for (const item of query.data.taskBlocks) {
      push(`taskBlock:${item.id}`, 'taskBlock', item.title, item.startsAt, item.endsAt, {
        status: item.status,
        taskId: item.taskId,
        outsideAvailability: item.outsideAvailability,
      });
    }
    return result;
  }, [query.data, days, timeZone]);

  /** Availability shading rendered behind events (RBC background events). */
  const background = useMemo<CalendarEvent[]>(() => {
    if (!query.data) return [];
    const result: CalendarEvent[] = [];
    for (const [index, item] of query.data.availability.entries()) {
      for (const piece of splitAcrossDays(item.startsAt, item.endsAt, timeZone)) {
        if (!days.includes(piece.date)) continue;
        const { start, end } = segmentToDateRange(piece);
        result.push({
          id: `availability-${index}:${piece.date}`,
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
  }, [query.data, days, timeZone, t]);

  const selected = interactive.find((event) => event.id === selectedId) ?? null;
  const freeMinutes = Object.values(query.data?.freeMinutesByDay ?? {}).reduce(
    (sum, value) => sum + value,
    0,
  );

  const placedTaskIds = new Set((query.data?.taskBlocks ?? []).map((block) => block.taskId));
  const openTasks: DragTask[] = (tasks.data?.items ?? [])
    .filter((task) => task.status !== 'DONE' && task.status !== 'DRAFT')
    .filter((task) => !placedTaskIds.has(task.id))
    .map((task) => ({
      id: task.id,
      title: task.title,
      dueDate: task.dueDate,
      estimatedMinutes: task.estimatedMinutes,
    }));

  const stepDays = view === 'day' ? 3 : view === 'week' ? 7 : 30;
  const baseFrom =
    view === 'day' ? date : view === 'week' ? weekStartOf(date, weekStartsOn) : startOfMonth(date);
  const baseTo =
    view === 'day' ? date : view === 'week' ? addLocalDays(baseFrom, 6) : endOfMonth(date);
  const listTo = addLocalDays(baseTo, stepDays * extraPeriods);
  const overdueTasks = openTasks.filter((task) => task.dueDate && task.dueDate < today);
  const rangeTasks = openTasks.filter(
    (task) => task.dueDate && task.dueDate >= baseFrom && task.dueDate <= listTo,
  );
  const undatedTasks = openTasks.filter((task) => !task.dueDate);
  const visibleTasks = new Map<string, DragTask>();
  if (showOverdue) for (const task of overdueTasks) visibleTasks.set(task.id, task);
  for (const task of rangeTasks) visibleTasks.set(task.id, task);
  for (const task of undatedTasks) visibleTasks.set(task.id, task);
  const taskGroups = groupTasksByDeadline([...visibleTasks.values()]);
  const unplacedFlexible = (query.data?.flexible ?? []).filter((item) => item.startsAt === null);
  const flexibleBlockById = new Map((flexibleBlocks.data ?? []).map((block) => [block.id, block]));

  /** Month summary per day: task-block count + planned minutes. */
  const monthStats = useMemo(() => {
    const stats = new Map<string, { blocks: number; minutes: number }>();
    for (const segment of interactive) {
      if (segment.kind !== 'taskBlock') continue;
      const current = stats.get(segment.date) ?? { blocks: 0, minutes: 0 };
      current.blocks += 1;
      current.minutes += segment.endMinutes - segment.startMinutes;
      stats.set(segment.date, current);
    }
    return stats;
  }, [interactive]);

  const navigate = (nextDate: string, nextView: CalendarViewMode = view) => {
    router.replace(`${APP_ROUTES.CALENDAR}?view=${nextView}&date=${nextDate}`);
  };

  const shift = (direction: 1 | -1) => {
    if (view === 'day') return navigate(addLocalDays(date, direction));
    if (view === 'week') return navigate(addLocalDays(date, 7 * direction));
    return navigate(addMonths(date, direction));
  };

  /** Coerce an RBC slot value (Date or ISO string) into a Date. */
  const asDate = (value: string | Date): Date => (value instanceof Date ? value : new Date(value));

  /** Move/resize of an existing task block → PATCH on the 15-min grid. */
  const patchBlockFrom = (id: string, start: Date, end: Date) => {
    const startWall = dateRangeToWall(start);
    const duration = Math.max(15, snap(minutesOf(end) - minutesOf(start) || 0));
    const startTime = instantFromLocal(startWall.date, startWall.minutes, timeZone);
    updateBlock.mutate({
      id,
      patch: {
        startsAt: startTime.toISOString(),
        endsAt: new Date(startTime.getTime() + duration * 60_000).toISOString(),
      },
    });
  };

  const onEventDrop = ({
    event,
    start,
    end,
  }: {
    event: CalendarEvent;
    start: string | Date;
    end: string | Date;
  }) => {
    if (event.kind !== 'taskBlock') return;
    patchBlockFrom(event.id.split(':')[1], asDate(start), asDate(end));
  };

  /** A task or flexible occurrence dragged from the side panel onto the grid. */
  const onDropFromOutside = ({ start }: { start: string | Date; end: string | Date }) => {
    const pending = pendingDrag;
    if (!pending) return;
    const startWall = dateRangeToWall(asDate(start));
    const startTime = instantFromLocal(startWall.date, startWall.minutes, timeZone);
    if (pending.type === 'task') {
      const duration = dragDurationMinutes(pending.task.estimatedMinutes);
      createBlock.mutate({
        taskId: pending.task.id,
        startsAt: startTime.toISOString(),
        endsAt: new Date(startTime.getTime() + duration * 60_000).toISOString(),
      });
    } else {
      placeFlexible.mutate({ id: pending.occurrence.id, startsAt: startTime.toISOString() });
    }
    setPendingDrag(null);
  };

  const eventPropGetter = (event: CalendarEvent) => ({
    className: segmentClass(event.kind, event.isPreferred),
  });

  const dayPropGetter = (day: Date): React.HTMLAttributes<HTMLDivElement> => {
    if (view !== 'month') return {};
    const iso = wallIso(day);
    const stat = monthStats.get(iso);
    if (!stat) return {};
    return {
      'aria-label': t('month.summary', { date: iso, blocks: stat.blocks, minutes: stat.minutes }),
    };
  };

  const components = useMemo(
    () =>
      ({
        event: (props: { event: CalendarEvent }) => (
          <SegmentEventContent
            segment={props.event}
            labels={labels}
            selected={props.event.id === selectedId}
          />
        ),
        month: {
          event: (props: { event: CalendarEvent }) => (
            <SegmentEventContent
              segment={props.event}
              labels={labels}
              selected={props.event.id === selectedId}
              compact
            />
          ),
        },
        // Keep the old drag-target testid on RBC's day columns (e2e).
        // The declared type is an opaque ComponentType; the runtime props
        // are DayColumnWrapper's (children, className, style, date, innerRef).
        dayColumnWrapper: DayColumnTestid,
      }) as unknown as Components<CalendarEvent>,
    [selectedId, labels],
  );

  const rbcDate = useMemo(() => wallDate(date), [date]);

  return (
    <SkeletonHandoff
      loading={query.isLoading}
      skeleton={
        <div className="flex flex-col gap-5">
          <header className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-col gap-2">
              <Skeleton className="h-9 w-56" />
              <Skeleton className="h-4 w-72 max-w-full" />
            </div>
          </header>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_260px]">
            <div role="status" aria-label={t('loading')} className="flex flex-col gap-1 p-4">
              <div className="flex gap-1">
                {Array.from({ length: 7 }, (_, index) => (
                  <Skeleton key={index} className="h-16 flex-1" />
                ))}
              </div>
              {Array.from({ length: 6 }, (_, index) => (
                <div key={index} className="flex gap-1">
                  {Array.from({ length: 7 }, (_, day) => (
                    <Skeleton key={day} className="h-14 flex-1" />
                  ))}
                </div>
              ))}
              <span className="sr-only">{t('loading')}</span>
            </div>
          </div>
        </div>
      }
    >
      <DashboardZones className="flex flex-col gap-5">
        <Zone>
          <header className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-3xl font-normal tracking-tight text-ink dark:text-white">
                {t('title')}
              </h1>
              <p className="text-xs text-muted-foreground sm:text-sm">{t('subtitle')}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <PillButton variant="ghost" onClick={() => shift(-1)} aria-label={t('previous')}>
                ‹
              </PillButton>
              <PillButton variant="ghost" onClick={() => navigate(today)}>
                {t('today')}
              </PillButton>
              <PillButton variant="ghost" onClick={() => shift(1)} aria-label={t('next')}>
                ›
              </PillButton>
              <div className="flex gap-1" role="group" aria-label={t('viewLabel')}>
                {VIEWS.map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={view === mode}
                    onClick={() => navigate(date, mode)}
                    className={cn(
                      'rounded-control px-3 py-1.5 text-xs font-medium transition-colors',
                      view === mode
                        ? 'bg-ink text-white dark:bg-white dark:text-ink'
                        : 'bg-white/70 text-muted-foreground hover:bg-white dark:bg-white/10 dark:text-muted-foreground dark:hover:bg-white/20',
                    )}
                  >
                    {t(`views.${mode}`)}
                  </button>
                ))}
              </div>
              <PillLink href={APP_ROUTES.CALENDAR_SETUP} variant="primary" size="sm">
                {t('setup')}
              </PillLink>
            </div>
          </header>
        </Zone>
        <Zone>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_260px]">
            <Surface className="min-w-0">
              {query.isLoading ? (
                <div role="status" aria-label={t('loading')} className="p-4">
                  <div className="flex gap-1">
                    {Array.from({ length: 7 }, (_, index) => (
                      <Skeleton key={index} className="h-16 flex-1" />
                    ))}
                  </div>
                  <div className="mt-1 flex flex-col gap-1">
                    {Array.from({ length: 6 }, (_, index) => (
                      <div key={index} className="flex gap-1">
                        {Array.from({ length: 7 }, (_, day) => (
                          <Skeleton key={day} className="h-14 flex-1" />
                        ))}
                      </div>
                    ))}
                  </div>
                  <span className="sr-only">{t('loading')}</span>
                </div>
              ) : query.isError ? (
                <div className="flex flex-col gap-3 p-6">
                  <p className="text-sm text-red-600 dark:text-red-400">{t('error')}</p>
                  <PillButton onClick={() => query.refetch()}>{t('retry')}</PillButton>
                </div>
              ) : (
                <DragAndDropCalendar
                  localizer={calendarLocalizerFor(WEEK_START_INDEX[weekStartsOn])}
                  events={interactive}
                  backgroundEvents={background}
                  view={view}
                  date={rbcDate}
                  onNavigate={(nextDate: Date) => navigate(wallIso(nextDate))}
                  onView={(nextView: View) => navigate(date, nextView as CalendarViewMode)}
                  startAccessor="start"
                  endAccessor="end"
                  tooltipAccessor={(event: CalendarEvent) => labels.block(event)}
                  step={15}
                  timeslots={4}
                  min={wallTime(0, 0)}
                  max={wallTime(23, 59)}
                  scrollToTime={wallTime(8, 0)}
                  views={VIEWS as View[]}
                  components={components}
                  eventPropGetter={eventPropGetter}
                  dayPropGetter={dayPropGetter}
                  formats={{ timeGutterFormat: (value: Date) => hourLabel(value) }}
                  messages={{ showMore: (target: number) => t('showMore', { count: target }) }}
                  selectable
                  resizable
                  onEventDrop={onEventDrop}
                  onEventResize={onEventDrop}
                  onSelectEvent={(event: CalendarEvent) => setSelectedId(event.id)}
                  onDropFromOutside={onDropFromOutside}
                  dragFromOutsideItem={() => externalDragPreview}
                />
              )}
            </Surface>

            <div className="flex flex-col gap-3">
              <Surface variant="plain" className="flex flex-col gap-2">
                <h2 className="text-sm font-semibold text-ink dark:text-white">
                  {t('panel.free')}
                </h2>
                <p className="text-2xl font-normal text-ink dark:text-white">
                  {Math.round((freeMinutes / 60) * 10) / 10} h
                </p>
                <div className="flex flex-wrap gap-1 text-[10px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <span className="size-2 rounded-full bg-sage" /> {t('legend.availability')}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="size-2 rounded-full bg-lavender" /> {t('legend.fixed')}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="size-2 rounded-full bg-sky" /> {t('legend.event')}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="size-2 rounded-full bg-ink" /> {t('legend.taskBlock')}
                  </span>
                </div>
              </Surface>

              {selected?.kind === 'taskBlock' && selected.taskId ? (
                <TaskDetailsPanel
                  taskId={selected.taskId}
                  blockId={selected.id.split(':')[1]}
                  onClose={() => setSelectedId(null)}
                />
              ) : selected ? (
                <Surface
                  variant="plain"
                  className="flex flex-col gap-2"
                  data-testid="calendar-selection"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-sm font-semibold text-ink dark:text-white">
                      {selected.title}
                    </h2>
                    <Badge variant="lavender">{t(`legend.${KIND_LABEL[selected.kind]}`)}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {selected.date} · {wallTimeLabel(selected.startMinutes)}–
                    {wallTimeLabel(selected.endMinutes)}
                  </p>
                  <PillButton variant="ghost" onClick={() => setSelectedId(null)}>
                    {t('panel.close')}
                  </PillButton>
                </Surface>
              ) : null}

              <Surface variant="plain" className="flex flex-col gap-2">
                <h2 className="text-sm font-semibold text-ink dark:text-white">
                  {t('panel.tasks')}
                </h2>
                <p className="text-[11px] text-muted-foreground">{t('panel.dragHint')}</p>
                {overdueTasks.length > 0 ? (
                  <PillButton
                    type="button"
                    size="sm"
                    variant="outline"
                    aria-pressed={showOverdue}
                    onClick={() => setShowOverdue((value) => !value)}
                  >
                    {showOverdue ? t('panel.hideOverdue') : t('panel.viewOverdue')}
                  </PillButton>
                ) : null}
                <div className="flex max-h-72 flex-col gap-1.5 overflow-y-auto">
                  {taskGroups.length === 0 ? (
                    <p className="text-xs text-muted-foreground">{t('panel.noTasks')}</p>
                  ) : (
                    taskGroups.map((group) => (
                      <div key={group.dueDate ?? 'none'} className="flex flex-col gap-1.5">
                        <h3 className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                          {group.dueDate ? deadlineLabel(group.dueDate) : t('panel.noDeadline')}
                        </h3>
                        {group.tasks.map((task) => (
                          <TaskChip
                            key={task.id}
                            task={task}
                            onPick={(picked) => setPendingDrag({ type: 'task', task: picked })}
                          />
                        ))}
                      </div>
                    ))
                  )}
                </div>
                <PillButton
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setExtraPeriods((value) => value + 1)}
                >
                  {t('panel.nextDays', { days: stepDays })}
                </PillButton>
              </Surface>

              {unplacedFlexible.length > 0 || placeFlexible.isError ? (
                <Surface variant="plain" className="flex flex-col gap-2">
                  <h2 className="text-sm font-semibold text-ink dark:text-white">
                    {t('panel.flexible')}
                  </h2>
                  <div className="flex max-h-64 flex-col gap-1.5 overflow-y-auto">
                    {unplacedFlexible.map((occurrence) => {
                      const block = flexibleBlockById.get(occurrence.flexibleBlockId);
                      return (
                        <FlexibleChip
                          key={occurrence.id}
                          occurrence={occurrence}
                          total={block?.timesPerWeek ?? occurrence.occurrence}
                          weekLabel={t('panel.weekOf', { week: occurrence.weekStart })}
                          onPick={(picked) =>
                            setPendingDrag({
                              type: 'flexible',
                              occurrence: picked,
                              durationMinutes: block?.durationMinutes ?? 25,
                            })
                          }
                        />
                      );
                    })}
                  </div>
                  {placeFlexible.isError ? (
                    <p role="alert" className="text-xs text-red-600 dark:text-red-400">
                      {t('panel.flexibleError')}
                    </p>
                  ) : null}
                </Surface>
              ) : null}
            </div>
          </div>

          {view === 'month' ? (
            <details className="rounded-tile border border-black/5 p-3 text-sm dark:border-white/10">
              <summary className="cursor-pointer font-medium text-ink dark:text-white">
                {t('month.list')}
              </summary>
              <ul className="mt-2 grid gap-1 text-xs text-muted-foreground sm:grid-cols-2">
                {days.map((day) => {
                  const stat = monthStats.get(day) ?? { blocks: 0, minutes: 0 };
                  return (
                    <li key={day}>
                      {t('month.summary', {
                        date: day,
                        blocks: stat.blocks,
                        minutes: stat.minutes,
                      })}
                    </li>
                  );
                })}
              </ul>
            </details>
          ) : null}
        </Zone>
      </DashboardZones>
    </SkeletonHandoff>
  );
}
