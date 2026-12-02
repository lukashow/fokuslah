'use client';

import { useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  DndContext,
  PointerSensor,
  useDraggable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { APP_ROUTES, type Weekday } from '@fokuslah/shared';
import { cn } from '@fokuslah/ui/lib/utils';
import { Badge, PillButton, Surface, pillButtonClasses } from '@/components/design';
import { useTasksQuery } from '@/features/tasks';
import { usePreferencesQuery } from '@/features/users';
import { Link, useRouter } from '@/i18n/navigation';
import {
  useCalendarViewQuery,
  useDeleteTaskBlockMutation,
  useCreateTaskBlockMutation,
  useUpdateTaskBlockMutation,
} from './hooks';
import {
  addLocalDays,
  addMonths,
  eachLocalDate,
  instantFromLocal,
  localDateIn,
  monthGrid,
  splitAcrossDays,
  weekStartOf,
} from './dates';
import {
  MonthGrid,
  PX_PER_MINUTE,
  WeekGrid,
  type CalendarSegment,
  type GridLabels,
  type SegmentKind,
} from './grids';

type CalendarViewMode = 'day' | 'week' | 'month';
const VIEWS: CalendarViewMode[] = ['day', 'week', 'month'];

const KIND_LABEL: Record<SegmentKind, string> = {
  availability: 'availability',
  fixed: 'fixed',
  event: 'event',
  flexible: 'flexible',
  taskBlock: 'taskBlock',
};

function TaskChip({ id, title }: { id: string; title: string }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `task:${id}`,
  });
  return (
    <button
      ref={setNodeRef}
      type="button"
      {...attributes}
      {...listeners}
      data-testid={`calendar-task-${id}`}
      style={
        transform ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` } : undefined
      }
      className={cn(
        'w-full cursor-grab rounded-control border border-black/5 bg-white/80 px-3 py-2 text-left text-xs font-medium text-ink shadow-sm active:cursor-grabbing dark:border-white/10 dark:bg-white/10 dark:text-white',
        isDragging && 'opacity-60',
      )}
    >
      {title}
    </button>
  );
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

  const days = useMemo(() => {
    if (view === 'day') return [date];
    if (view === 'month') return monthGrid(date, weekStartsOn);
    const start = weekStartOf(date, weekStartsOn);
    return eachLocalDate(start, addLocalDays(start, 6));
  }, [view, date, weekStartsOn]);
  const from = days[0];
  const to = days[days.length - 1];

  const query = useCalendarViewQuery(from, to);
  const tasks = useTasksQuery({});
  const createBlock = useCreateTaskBlockMutation();
  const updateBlock = useUpdateTaskBlockMutation();
  const deleteBlock = useDeleteTaskBlockMutation();
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const segments = useMemo(() => {
    if (!query.data) return [];
    const result: CalendarSegment[] = [];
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
        result.push({ id: `${id}:${piece.date}`, kind, title, ...piece, ...extra });
      }
    };
    for (const [index, item] of query.data.availability.entries()) {
      push(
        `availability-${index}`,
        'availability',
        t('legend.available'),
        item.startsAt,
        item.endsAt,
        {
          isPreferred: item.isPreferred,
          isDefault: item.isDefault,
        },
      );
    }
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
    return result.sort((a, b) => a.startMinutes - b.startMinutes);
  }, [query.data, days, timeZone, t]);

  const selected = segments.find((segment) => segment.id === selectedId) ?? null;
  const unplaced = query.data?.flexible.filter((item) => item.startsAt === null) ?? [];
  const freeMinutes = Object.values(query.data?.freeMinutesByDay ?? {}).reduce(
    (sum, value) => sum + value,
    0,
  );
  const dayHeading = (value: string | number) => {
    const source = typeof value === 'string' && value.length === 10 ? value : days[0];
    const formatter = new Intl.DateTimeFormat(undefined, {
      timeZone: 'UTC',
      weekday: 'short',
      day: 'numeric',
      ...(view === 'month' ? { month: 'short' as const } : {}),
    });
    return formatter.format(new Date(`${source}T00:00:00Z`));
  };
  const labels: GridLabels = {
    hours: (hour) => `${String(hour).padStart(2, '0')}:00`,
    dayHeading: (value) => value,
    block: (segment) =>
      `${t(`legend.${KIND_LABEL[segment.kind]}`)}: ${segment.title}, ${segment.date} ${String(
        Math.floor(segment.startMinutes / 60),
      ).padStart(2, '0')}:${String(segment.startMinutes % 60).padStart(2, '0')}`,
    auto: t('badges.auto'),
    conflict: t('badges.conflict'),
    outside: t('badges.outside'),
    unplaced: t('badges.unplaced'),
  };

  const navigate = (nextDate: string, nextView: CalendarViewMode = view) => {
    router.replace(`${APP_ROUTES.CALENDAR}?view=${nextView}&date=${nextDate}`);
  };

  const shift = (direction: 1 | -1) => {
    if (view === 'day') return navigate(addLocalDays(date, direction));
    if (view === 'week') return navigate(addLocalDays(date, 7 * direction));
    return navigate(addMonths(date, direction));
  };

  const onDragEnd = (event: DragEndEvent) => {
    if (!event.over) return;
    const activeId = String(event.active.id);
    if (!activeId.startsWith('task:')) return;
    const targetDate = String(event.over.id).replace('day:', '');
    const task = (tasks.data?.items ?? []).find((item) => item.id === activeId.slice(5));
    if (!task) return;
    // Calendar §3 asks for a 50-minute default, but BR-CAL-04 only allows
    // 15-minute blocks; snap the default to the grid (CR-0016).
    const requested = Math.min(120, Math.max(25, task.estimatedMinutes ?? 50));
    const duration = Math.round(requested / 15) * 15;
    const pointer = event.activatorEvent as PointerEvent;
    const y = pointer.clientY + event.delta.y - event.over.rect.top;
    const minutes = Math.max(0, Math.min(1440 - duration, Math.round(y / PX_PER_MINUTE / 15) * 15));
    const startsAt = instantFromLocal(targetDate, minutes, timeZone);
    createBlock.mutate({
      taskId: task.id,
      startsAt: startsAt.toISOString(),
      endsAt: new Date(startsAt.getTime() + duration * 60_000).toISOString(),
    });
  };

  return (
    <DndContext sensors={sensors} onDragEnd={onDragEnd}>
      <div className="flex flex-col gap-5">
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
                    'rounded-control px-3 py-1.5 text-xs font-medium',
                    view === mode ? 'bg-ink text-white' : 'bg-white/70 text-muted-foreground',
                  )}
                >
                  {t(`views.${mode}`)}
                </button>
              ))}
            </div>
            <Link
              href={APP_ROUTES.CALENDAR_SETUP}
              className={pillButtonClasses({ variant: 'primary', size: 'sm' })}
            >
              {t('setup')}
            </Link>
          </div>
        </header>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_260px]">
          <Surface className="min-w-0">
            {query.isLoading ? (
              <p className="p-6 text-sm text-muted-foreground">{t('loading')}</p>
            ) : query.isError ? (
              <div className="flex flex-col gap-3 p-6">
                <p className="text-sm text-red-600 dark:text-red-400">{t('error')}</p>
                <PillButton onClick={() => query.refetch()}>{t('retry')}</PillButton>
              </div>
            ) : view === 'month' ? (
              <MonthGrid
                days={days}
                month={date}
                segments={segments}
                freeMinutesByDay={query.data?.freeMinutesByDay ?? {}}
                onSelectDay={(day) => navigate(day, 'day')}
                labels={{
                  ...labels,
                  summary: (value, blocks, minutes) =>
                    t('month.summary', { date: value, blocks, minutes }),
                  listTitle: t('month.list'),
                }}
                dayHeading={dayHeading}
              />
            ) : (
              <WeekGrid
                days={days}
                segments={segments}
                selectedId={selectedId}
                onSelect={(segment) => setSelectedId(segment.id)}
                labels={labels}
                dayHeading={dayHeading}
              />
            )}
          </Surface>

          <div className="flex flex-col gap-3">
            <Surface variant="plain" className="flex flex-col gap-2">
              <h2 className="text-sm font-semibold text-ink dark:text-white">{t('panel.free')}</h2>
              <p className="text-2xl font-normal text-ink dark:text-white">
                {Math.round((freeMinutes / 60) * 10) / 10} h
              </p>
              <div className="flex flex-wrap gap-1 text-[10px] text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <span className="size-2 rounded-full bg-sage" /> {t('legend.available')}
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

            {selected ? (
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
                  {selected.date} ·{' '}
                  {String(Math.floor(selected.startMinutes / 60)).padStart(2, '0')}:
                  {String(selected.startMinutes % 60).padStart(2, '0')}–
                  {String(Math.floor(selected.endMinutes / 60)).padStart(2, '0')}:
                  {String(selected.endMinutes % 60).padStart(2, '0')}
                </p>
                {selected.kind === 'taskBlock' && selected.status === 'PLANNED' ? (
                  <div className="flex flex-col gap-2">
                    <Link
                      className="rounded-control bg-ink px-3 py-2 text-center text-xs font-medium text-white"
                      href={`${APP_ROUTES.FOCUS}?taskBlockId=${selected.id.split(':')[1]}&task=${selected.taskId}`}
                    >
                      {t('panel.start')}
                    </Link>
                    <div className="flex gap-2">
                      <PillButton
                        variant="ghost"
                        className="flex-1"
                        disabled={updateBlock.isPending}
                        onClick={() =>
                          updateBlock.mutate({
                            id: selected.id.split(':')[1],
                            patch: { status: 'DONE' },
                          })
                        }
                      >
                        {t('panel.done')}
                      </PillButton>
                      <PillButton
                        variant="ghost"
                        className="flex-1"
                        disabled={updateBlock.isPending}
                        onClick={() =>
                          updateBlock.mutate({
                            id: selected.id.split(':')[1],
                            patch: { status: 'CANCELLED' },
                          })
                        }
                      >
                        {t('panel.cancel')}
                      </PillButton>
                    </div>
                    <PillButton
                      variant="ghost"
                      disabled={deleteBlock.isPending}
                      onClick={() => deleteBlock.mutate(selected.id.split(':')[1])}
                    >
                      {t('panel.delete')}
                    </PillButton>
                  </div>
                ) : null}
                <PillButton variant="ghost" onClick={() => setSelectedId(null)}>
                  {t('panel.close')}
                </PillButton>
              </Surface>
            ) : null}

            <Surface variant="plain" className="flex flex-col gap-2">
              <h2 className="text-sm font-semibold text-ink dark:text-white">{t('panel.tasks')}</h2>
              <p className="text-[11px] text-muted-foreground">{t('panel.dragHint')}</p>
              <div className="flex max-h-64 flex-col gap-1.5 overflow-y-auto">
                {(tasks.data?.items ?? [])
                  .filter((task) => task.status !== 'DONE' && task.status !== 'DRAFT')
                  .map((task) => (
                    <TaskChip key={task.id} id={task.id} title={task.title} />
                  ))}
              </div>
            </Surface>

            {unplaced.length > 0 ? (
              <Surface variant="peach" className="flex flex-col gap-1">
                <h2 className="text-sm font-semibold text-ink">{t('panel.unplaced')}</h2>
                <ul className="flex flex-col gap-1 text-xs text-ink">
                  {unplaced.map((item) => (
                    <li key={item.id}>
                      {item.title} · {t('panel.weekOf', { week: item.weekStart })}
                    </li>
                  ))}
                </ul>
              </Surface>
            ) : null}
          </div>
        </div>
      </div>
    </DndContext>
  );
}
