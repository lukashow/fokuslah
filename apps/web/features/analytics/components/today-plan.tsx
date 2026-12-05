'use client';

import { useTranslations } from 'next-intl';
import { APP_ROUTES } from '@fokuslah/shared';
import { Link } from '@/i18n/navigation';
import { Badge, Skeleton, SkeletonRows, Surface, TodoCheckboxItem } from '@/components/design';
import { Rise } from '@/components/motion/dashboard-motion';
import { useCalendarViewQuery } from '@/features/calendar';
import { useUpdateTaskMutation, useTasksQuery } from '@/features/tasks';
import { usePreferencesQuery } from '@/features/users';

function localDate(timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function localTime(instant: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(instant));
}

/** analytics §8: today's task blocks in time order, with free minutes and starts. */
export function TodayPlan() {
  const t = useTranslations('dashboard.todayPlan');
  const tt = useTranslations('tasks');
  const preferences = usePreferencesQuery();
  const timeZone = preferences.data?.timezone ?? 'UTC';
  const today = localDate(timeZone);
  const calendar = useCalendarViewQuery(today, today);
  const due = useTasksQuery({ due: 'TODAY' });
  const update = useUpdateTaskMutation();
  const blocks = [...(calendar.data?.taskBlocks ?? [])].sort((a, b) =>
    a.startsAt.localeCompare(b.startsAt),
  );

  return (
    <Surface className="flex h-full flex-col gap-3" data-testid="dashboard-today-plan">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-medium tracking-tight">{t('title')}</h2>
        {calendar.isLoading ? <Skeleton className="h-6 w-16" /> : null}
        {!calendar.isLoading ? (
          <Link
            prefetch
            href={APP_ROUTES.CALENDAR}
            className="text-xs font-medium text-muted-foreground underline-offset-2 hover:text-ink hover:underline dark:hover:text-white"
          >
            {t('viewAll')}
          </Link>
        ) : null}
      </div>
      {calendar.isLoading ? (
        <div role="status" aria-label={t('loading')} className="flex flex-col gap-3">
          <SkeletonRows count={3} />
          <span className="sr-only">{t('loading')}</span>
        </div>
      ) : null}
      {!calendar.isLoading && blocks.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('empty')}</p>
      ) : (
        <ul className="flex flex-col divide-y rounded-tile border border-black/5 dark:border-white/10">
          {blocks.map((block, index) => (
            <li key={block.id}>
              <Rise when={!calendar.isLoading} delay={index * 0.06}>
                <div className="flex flex-wrap items-center gap-3 px-3 py-2">
                  <span className="w-24 text-xs tabular-nums text-muted-foreground">
                    {localTime(block.startsAt, timeZone)}–{localTime(block.endsAt, timeZone)}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink dark:text-white">
                    {block.title}
                  </span>
                  <Badge variant={block.status === 'DONE' ? 'sage' : 'lavender'}>
                    {block.status}
                  </Badge>
                  {block.status === 'PLANNED' ? (
                    <Link
                      prefetch
                      href={`${APP_ROUTES.FOCUS}?taskBlockId=${block.id}&task=${block.taskId}`}
                      className="text-xs font-medium text-ink underline-offset-2 hover:underline dark:text-white"
                    >
                      {t('start')}
                    </Link>
                  ) : null}
                </div>
              </Rise>
            </li>
          ))}
        </ul>
      )}
      <ul className="flex flex-col gap-1 border-t border-black/5 pt-2 dark:border-white/10">
        {due.isLoading ? <Skeleton className="h-5 w-40" /> : null}
        {(due.data?.items ?? []).map((task, index) => (
          <li key={task.id}>
            <Rise when={!due.isLoading} delay={index * 0.06}>
              <TodoCheckboxItem
                checked={task.status === 'DONE'}
                ariaLabel={tt('complete', { title: task.title })}
                onCheckedChange={() =>
                  update.mutate({
                    id: task.id,
                    patch: { status: task.status === 'DONE' ? 'TODO' : 'DONE' },
                  })
                }
                label={<span className="truncate">{task.title}</span>}
              />
            </Rise>
          </li>
        ))}
      </ul>
    </Surface>
  );
}
