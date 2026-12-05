'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { APP_ROUTES } from '@fokuslah/shared';
import { Input } from '@fokuslah/ui';
import { Link } from '@/i18n/navigation';
import { Badge, Skeleton, SkeletonRows, Surface, TodoCheckboxItem } from '@/components/design';
import { useCalendarViewQuery } from '@/features/calendar';
import { useCreateTaskMutation, useUpdateTaskMutation, useTasksQuery } from '@/features/tasks';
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
  const create = useCreateTaskMutation();
  const [quickTitle, setQuickTitle] = useState('');

  const addQuickTodo = (event: React.FormEvent) => {
    event.preventDefault();
    const title = quickTitle.trim();
    if (!title) return;
    create.mutate({ title, dueDate: today }, { onSuccess: () => setQuickTitle('') });
  };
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
          {blocks.map((block) => (
            <li key={block.id} className="flex flex-wrap items-center gap-3 px-3 py-2">
              <span className="w-24 text-xs tabular-nums text-muted-foreground">
                {localTime(block.startsAt, timeZone)}–{localTime(block.endsAt, timeZone)}
              </span>
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink dark:text-white">
                {block.title}
              </span>
              <Badge variant={block.status === 'DONE' ? 'sage' : 'lavender'}>{block.status}</Badge>
              {block.status === 'PLANNED' ? (
                <Link
                  prefetch
                  href={`${APP_ROUTES.FOCUS}?taskBlockId=${block.id}&task=${block.taskId}`}
                  className="text-xs font-medium text-ink underline-offset-2 hover:underline dark:text-white"
                >
                  {t('start')}
                </Link>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      <ul className="flex flex-col gap-1 border-t border-black/5 pt-2 dark:border-white/10">
        {due.isLoading ? <Skeleton className="h-5 w-40" /> : null}
        {(due.data?.items ?? []).map((task) => (
          <li key={task.id}>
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
          </li>
        ))}
      </ul>
      <form className="flex gap-2" onSubmit={addQuickTodo}>
        <label className="sr-only" htmlFor="dashboard-quick-todo">
          {t('quickAdd')}
        </label>
        <Input
          id="dashboard-quick-todo"
          variant="compact"
          value={quickTitle}
          onChange={(event) => setQuickTitle(event.target.value)}
          placeholder={t('quickAdd')}
          className="min-w-0 flex-1"
          disabled={create.isPending}
        />
        <button
          type="submit"
          className="shrink-0 rounded-control border border-black/10 px-3 py-1.5 text-xs font-medium disabled:opacity-50 dark:border-white/15"
          disabled={create.isPending || quickTitle.trim().length === 0}
        >
          {t('add')}
        </button>
      </form>
      {create.isError ? (
        <p role="alert" className="text-xs text-red-600 dark:text-red-400">
          {t('quickAddError')}
        </p>
      ) : null}
    </Surface>
  );
}
