'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { TaskListQuery } from '@fokuslah/schemas';
import { cn } from '@fokuslah/ui/lib/utils';
import { Badge, PillButton, Surface } from '@/components/design';
import {
  useCreateTaskMutation,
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
  const [title, setTitle] = useState('');
  const tasks = useTasksQuery({
    status: STATUS_FILTERS.find((item) => item.key === filter)?.status,
    due,
    search: search || undefined,
    page,
    limit: PAGE_SIZE,
  });
  const detail = useTaskDetailQuery(detailId);
  const create = useCreateTaskMutation();
  const update = useUpdateTaskMutation();
  const reorder = useReorderTasksMutation();

  // Search is debounced so typing does not fire a request per keystroke.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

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
    <div className="flex w-full max-w-3xl flex-col gap-5">
      <header>
        <h1 className="text-3xl font-normal leading-tight tracking-tight text-ink dark:text-white sm:text-[34px]">
          {t('title')}
        </h1>
        <p className="text-xs text-muted-foreground sm:text-sm">{t('body')}</p>
      </header>

      <Surface className="flex flex-col gap-4">
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const trimmed = title.trim();
            if (!trimmed) return;
            create.mutate({ title: trimmed }, { onSuccess: () => setTitle('') });
          }}
        >
          <label className="sr-only" htmlFor="quick-add">
            {t('quickAdd.label')}
          </label>
          <input
            id="quick-add"
            className="flex-1 rounded-control border border-black/10 bg-white/80 px-4 py-2.5 text-sm text-ink outline-none transition placeholder:text-muted-foreground focus:border-ink dark:border-white/15 dark:bg-white/10 dark:text-white dark:focus:border-white"
            placeholder={t('quickAdd.placeholder')}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            disabled={create.isPending}
          />
          <PillButton
            type="submit"
            disabled={create.isPending || title.trim().length === 0}
            className="shrink-0"
          >
            {t('quickAdd.submit')}
          </PillButton>
        </form>

        <div className="flex flex-col gap-3">
          <div role="group" aria-label={t('filters.label')} className="flex flex-wrap gap-2">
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

          <div role="group" aria-label={t('due.label')} className="flex flex-wrap gap-2">
            <FilterPill active={due === undefined} onClick={() => chooseDue(undefined)}>
              {t('due.any')}
            </FilterPill>
            {DUE_FILTERS.map((value) => (
              <FilterPill key={value} active={due === value} onClick={() => chooseDue(value)}>
                {t(`due.${value}`)}
              </FilterPill>
            ))}
          </div>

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
        </div>
      </Surface>

      {tasks.isLoading ? <p className="text-sm text-muted-foreground">{t('loading')}</p> : null}
      {tasks.isError ? (
        <p className="text-sm text-red-600 dark:text-red-400">{t('error')}</p>
      ) : null}
      {tasks.isSuccess && items.length === 0 ? (
        <Surface className="text-sm text-muted-foreground">{t('empty')}</Surface>
      ) : null}

      <ul className="flex flex-col divide-y divide-black/5 overflow-hidden rounded-card border border-black/10 bg-white/90 dark:divide-white/10 dark:border-white/10 dark:bg-[#1d1e24]/90">
        {items.map((task, index) => (
          <li
            key={task.id}
            draggable
            onDragStart={() => setDraggingId(task.id)}
            onDragEnd={() => setDraggingId(null)}
            onDragOver={(event) => event.preventDefault()}
            onDrop={() => dropOn(task.id)}
            className={cn(
              'flex items-center gap-3 px-3 py-2.5 transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.04]',
              draggingId === task.id && 'opacity-60',
            )}
          >
            <span
              aria-hidden="true"
              className="cursor-grab text-muted-foreground"
              title={t('drag')}
            >
              ⠿
            </span>
            <input
              type="checkbox"
              className="accent-ink dark:accent-white"
              aria-label={t('complete', { title: task.title })}
              checked={task.status === 'DONE'}
              onChange={() =>
                update.mutate({
                  id: task.id,
                  patch: { status: task.status === 'DONE' ? 'TODO' : 'DONE' },
                })
              }
            />
            <button
              type="button"
              className="min-w-0 flex-1 truncate text-left text-sm font-medium text-ink underline-offset-2 hover:underline dark:text-white"
              aria-label={t('openDetail', { title: task.title })}
              onClick={() => setDetailId(task.id)}
            >
              {task.title}
            </button>
            <Badge variant={task.priority === 'HIGH' ? 'peach' : 'neutral'}>{task.priority}</Badge>
            {task.dueDate ? (
              <span className="hidden text-xs text-muted-foreground sm:inline">{task.dueDate}</span>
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

      {create.isError || update.isError || reorder.isError ? (
        <p className="text-sm text-red-600 dark:text-red-400">{t('saveError')}</p>
      ) : null}

      {detailId ? (
        <Surface aria-label={t('detail.title')} className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-medium text-ink dark:text-white">{t('detail.title')}</h2>
            <PillButton variant="outline" size="sm" onClick={() => setDetailId(null)}>
              {t('detail.close')}
            </PillButton>
          </div>
          {detail.isLoading ? (
            <p className="text-sm text-muted-foreground">{t('loading')}</p>
          ) : null}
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
              <h3 className="text-sm font-medium text-ink dark:text-white">{t('detail.blocks')}</h3>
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
    </div>
  );
}
