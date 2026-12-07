'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { TaskListQuery } from '@fokuslah/schemas';
import { cn } from '@fokuslah/ui/lib/utils';
import { Skeleton } from '@/components/design/skeleton';
import { Badge, PillButton, Surface, SkeletonRows, TodoCheckboxItem } from '@/components/design';
import { DashboardZones, SkeletonHandoff, Zone } from '@/components/motion/dashboard-motion';
import { TaskAddForm } from './task-add-form';
import {
  useReorderTasksMutation,
  useTaskDetailQuery,
  useTasksQuery,
  useUpdateTaskMutation,
} from './hooks';

const STATUS_FILTERS: { key: 'open' | 'done'; status?: TaskListQuery['status'] }[] = [
  { key: 'open' },
  { key: 'done', status: 'DONE' },
];

const DUE_FILTERS: TaskListQuery['due'][] = ['TODAY', 'OVERDUE', 'UPCOMING', 'NONE'];

const PAGE_SIZE = 20;

function FilterPill({
  active,
  children,
  onClick,
}: {
  active: boolean;
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'rounded-control px-3 py-1.5 text-xs font-medium transition-colors',
        active
          ? 'bg-ink text-white'
          : 'bg-white/70 text-muted-foreground hover:text-ink dark:bg-white/10 dark:hover:text-white',
      )}
    >
      {children}
    </button>
  );
}

export function TaskList() {
  const t = useTranslations('tasks');
  const [filter, setFilter] = useState<'open' | 'done'>('open');
  const [due, setDue] = useState<TaskListQuery['due'] | undefined>();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const tasks = useTasksQuery({
    status: STATUS_FILTERS.find((item) => item.key === filter)?.status,
    due,
    search: search || undefined,
    page,
    limit: PAGE_SIZE,
  });
  const detail = useTaskDetailQuery(detailId);
  const update = useUpdateTaskMutation();
  const reorder = useReorderTasksMutation();

  useEffect(() => {
    if (!hasLoadedOnce && (tasks.isSuccess || tasks.isError || Boolean(tasks.data))) {
      setHasLoadedOnce(true);
    }
  }, [hasLoadedOnce, tasks.isSuccess, tasks.isError, tasks.data]);

  // Search is debounced so typing does not fire a request per keystroke.
  useEffect(() => {
    const next = searchInput.trim();
    if (next === search) return;
    const timer = window.setTimeout(() => {
      setSearch(next);
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput, search]);

  const items = tasks.data?.items ?? [];
  const meta = tasks.data?.page;
  const move = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= items.length) return;
    const ids = items.map((task) => task.id);
    const from = ids[index];
    const to = ids[target];
    if (!from || !to) return;
    ids[index] = to;
    ids[target] = from;
    reorder.mutate(ids);
  };

  const dropOn = (targetId: string) => {
    if (!draggingId || draggingId === targetId) return;
    const ids = items.map((task) => task.id);
    const from = ids.indexOf(draggingId);
    const to = ids.indexOf(targetId);
    if (from < 0 || to < 0) return;
    ids.splice(from, 1);
    ids.splice(to, 0, draggingId);
    reorder.mutate(ids);
    setDraggingId(null);
  };

  const chooseStatus = (key: 'open' | 'done') => {
    setFilter(key);
    setPage(1);
  };
  const chooseDue = (value: TaskListQuery['due'] | undefined) => {
    setDue(value);
    setPage(1);
  };

  return (
    <SkeletonHandoff
      loading={tasks.isLoading && !hasLoadedOnce}
      skeleton={
        <div className="flex w-full max-w-6xl flex-col gap-5">
          <header className="flex flex-col gap-2">
            <Skeleton className="h-9 w-56" />
            <Skeleton className="h-4 w-72 max-w-full" />
          </header>
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
            <div className="flex flex-col gap-4">
              <SkeletonRows count={6} />
              <span className="sr-only">{t('loading')}</span>
            </div>
          </div>
        </div>
      }
    >
      <DashboardZones className="flex w-full max-w-6xl flex-col gap-5">
        <Zone>
          <header>
            <h1 className="text-3xl font-normal leading-tight tracking-tight text-ink dark:text-white sm:text-[34px]">
              {t('title')}
            </h1>
            <p className="text-xs text-muted-foreground sm:text-sm">{t('body')}</p>
          </header>
        </Zone>
        <Zone>
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
            <section aria-label={t('listSection')} className="flex min-w-0 flex-col gap-4">
              <Surface className="flex flex-col gap-3">
                <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
                  {t('search.label')}
                  <input
                    type="search"
                    className="rounded-control border border-black/10 bg-white/80 px-4 py-2 text-sm text-ink outline-none placeholder:text-muted-foreground focus:border-ink dark:border-white/15 dark:bg-white/10 dark:text-white dark:focus:border-white"
                    placeholder={t('search.placeholder')}
                    value={searchInput}
                    onChange={(event) => setSearchInput(event.target.value)}
                  />
                </label>

                <div
                  role="group"
                  aria-labelledby="task-status-filter"
                  className="flex flex-col gap-2"
                >
                  <h2 id="task-status-filter" className="text-xs font-medium text-muted-foreground">
                    {t('filters.label')}
                  </h2>
                  <div className="flex flex-wrap gap-2">
                    {STATUS_FILTERS.map((item) => (
                      <FilterPill
                        key={item.key}
                        active={filter === item.key}
                        onClick={() => chooseStatus(item.key)}
                      >
                        {t(`filters.${item.key}`)}
                      </FilterPill>
                    ))}
                  </div>
                </div>

                <div role="group" aria-labelledby="task-due-filter" className="flex flex-col gap-2">
                  <h2 id="task-due-filter" className="text-xs font-medium text-muted-foreground">
                    {t('due.label')}
                  </h2>
                  <div className="flex flex-wrap gap-2">
                    <FilterPill active={due === undefined} onClick={() => chooseDue(undefined)}>
                      {t('due.any')}
                    </FilterPill>
                    {DUE_FILTERS.map((value) => (
                      <FilterPill
                        key={value}
                        active={due === value}
                        onClick={() => chooseDue(value)}
                      >
                        {t(`due.${value}`)}
                      </FilterPill>
                    ))}
                  </div>
                </div>
              </Surface>

              {tasks.isLoading ? <SkeletonRows count={5} /> : null}
              {tasks.isError ? (
                <p className="text-sm text-red-600 dark:text-red-400">{t('error')}</p>
              ) : null}
              {tasks.isSuccess && items.length === 0 ? (
                <Surface className="text-sm text-muted-foreground">{t('empty')}</Surface>
              ) : null}

              <ul
                className={cn(
                  'flex flex-col divide-y divide-black/5 overflow-hidden rounded-card border border-black/10 bg-white/90 transition-opacity dark:divide-white/10 dark:border-white/10 dark:bg-[#1d1e24]/90',
                  tasks.isPlaceholderData && 'opacity-60',
                )}
              >
                {items.map((task, index) => (
                  <li
                    key={task.id}
                    draggable
                    onDragStart={() => setDraggingId(task.id)}
                    onDragEnd={() => setDraggingId(null)}
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={() => dropOn(task.id)}
                    className={cn(draggingId === task.id && 'opacity-60')}
                  >
                    <TodoCheckboxItem
                      checked={task.status === 'DONE'}
                      ariaLabel={t('complete', { title: task.title })}
                      onCheckedChange={() =>
                        update.mutate({
                          id: task.id,
                          patch: { status: task.status === 'DONE' ? 'TODO' : 'DONE' },
                        })
                      }
                      label={
                        <button
                          type="button"
                          className="flex-1 truncate text-left underline-offset-2 hover:underline"
                          aria-label={t('openDetail', { title: task.title })}
                          onClick={() => setDetailId(task.id)}
                        >
                          {task.title}
                        </button>
                      }
                    >
                      <span
                        aria-hidden="true"
                        className="cursor-grab text-muted-foreground"
                        title={t('drag')}
                      >
                        ⠿
                      </span>
                      <Badge variant={task.priority === 'HIGH' ? 'peach' : 'neutral'}>
                        {task.priority}
                      </Badge>
                      {task.dueDate ? (
                        <span className="hidden text-xs text-muted-foreground sm:inline">
                          {task.dueDate}
                        </span>
                      ) : null}
                      <button
                        type="button"
                        aria-label={t('moveUp', { title: task.title })}
                        className="grid size-6 place-items-center rounded-control text-xs text-muted-foreground hover:bg-black/5 disabled:opacity-30 dark:hover:bg-white/10"
                        disabled={index === 0 || reorder.isPending}
                        onClick={() => move(index, -1)}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        aria-label={t('moveDown', { title: task.title })}
                        className="grid size-6 place-items-center rounded-control text-xs text-muted-foreground hover:bg-black/5 disabled:opacity-30 dark:hover:bg-white/10"
                        disabled={index === items.length - 1 || reorder.isPending}
                        onClick={() => move(index, 1)}
                      >
                        ↓
                      </button>
                    </TodoCheckboxItem>
                  </li>
                ))}
              </ul>

              {meta && meta.totalPages > 1 ? (
                <nav aria-label={t('pagination.label')} className="flex items-center gap-3 text-sm">
                  <PillButton
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((value) => Math.max(1, value - 1))}
                  >
                    {t('pagination.previous')}
                  </PillButton>
                  <span className="text-muted-foreground">
                    {t('pagination.status', { page: meta.page, total: meta.totalPages })}
                  </span>
                  <PillButton
                    variant="outline"
                    size="sm"
                    disabled={page >= meta.totalPages}
                    onClick={() => setPage((value) => value + 1)}
                  >
                    {t('pagination.next')}
                  </PillButton>
                </nav>
              ) : null}

              {update.isError || reorder.isError ? (
                <p className="text-sm text-red-600 dark:text-red-400">{t('saveError')}</p>
              ) : null}
            </section>

            <aside
              aria-label={t('addSection')}
              className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-5"
            >
              <TaskAddForm />
            </aside>
          </div>

          {detailId ? (
            <Surface aria-label={t('detail.title')} className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-medium text-ink dark:text-white">
                  {t('detail.title')}
                </h2>
                <PillButton variant="outline" size="sm" onClick={() => setDetailId(null)}>
                  {t('detail.close')}
                </PillButton>
              </div>
              {detail.isLoading ? <SkeletonRows count={3} /> : null}
              {detail.isError ? (
                <p role="alert" className="text-sm text-red-600 dark:text-red-400">
                  {t('error')}
                </p>
              ) : null}
              {detail.data ? (
                <>
                  <p className="text-sm font-medium text-ink dark:text-white">
                    {detail.data.task.title}
                  </p>
                  <dl className="grid grid-cols-2 gap-2 text-sm">
                    <dt className="text-muted-foreground">{t('detail.productive')}</dt>
                    <dd className="tabular-nums text-ink dark:text-white">
                      {Math.round(detail.data.task.productiveSecondsTotal / 60)} min
                    </dd>
                    <dt className="text-muted-foreground">{t('detail.estimate')}</dt>
                    <dd className="tabular-nums text-ink dark:text-white">
                      {detail.data.task.estimatedMinutes
                        ? `${detail.data.task.estimatedMinutes} min`
                        : t('detail.noEstimate')}
                    </dd>
                  </dl>
                  <h3 className="text-sm font-medium text-ink dark:text-white">
                    {t('detail.sessions')}
                  </h3>
                  {detail.data.sessions.length === 0 ? (
                    <p className="text-sm text-muted-foreground">{t('detail.noSessions')}</p>
                  ) : (
                    <ul className="flex flex-col gap-1 text-sm text-muted-foreground">
                      {detail.data.sessions.map((session) => (
                        <li key={session.sessionId}>
                          {new Date(session.startedAt).toLocaleString()} ·{' '}
                          {Math.round(session.productiveSeconds / 60)} min
                        </li>
                      ))}
                    </ul>
                  )}
                  <h3 className="text-sm font-medium text-ink dark:text-white">
                    {t('detail.blocks')}
                  </h3>
                  {detail.data.taskBlocks.length === 0 ? (
                    <p className="text-sm text-muted-foreground">{t('detail.noBlocks')}</p>
                  ) : (
                    <ul className="flex flex-col gap-1 text-sm text-muted-foreground">
                      {detail.data.taskBlocks.map((block) => (
                        <li key={block.id}>
                          {new Date(block.startsAt).toLocaleString()} · {block.status}
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              ) : null}
            </Surface>
          ) : null}
        </Zone>
      </DashboardZones>
    </SkeletonHandoff>
  );
}
