'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { TaskListQuery } from '@fokuslah/schemas';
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
    <div className="flex max-w-2xl flex-col gap-6">
      <header>
        <h1 className="text-2xl font-semibold text-slate-900">{t('title')}</h1>
        <p className="text-sm text-slate-600">{t('body')}</p>
      </header>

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
          className="flex-1 rounded-md border px-3 py-2 text-sm"
          placeholder={t('quickAdd.placeholder')}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          disabled={create.isPending}
        />
        <button
          type="submit"
          className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white"
          disabled={create.isPending || title.trim().length === 0}
        >
          {t('quickAdd.submit')}
        </button>
      </form>

      <div className="flex flex-col gap-3">
        <div role="group" aria-label={t('filters.label')} className="flex flex-wrap gap-2">
          {STATUS_FILTERS.map((item) => (
            <button
              key={item.key}
              type="button"
              aria-pressed={filter === item.key}
              className={`rounded-md border px-3 py-1 text-sm ${filter === item.key ? 'bg-slate-900 text-white' : 'text-slate-700'}`}
              onClick={() => chooseStatus(item.key)}
            >
              {t(`filters.${item.key}`)}
            </button>
          ))}
        </div>

        <div role="group" aria-label={t('due.label')} className="flex flex-wrap gap-2">
          <button
            type="button"
            aria-pressed={due === undefined}
            className={`rounded-md border px-3 py-1 text-sm ${due === undefined ? 'bg-slate-900 text-white' : 'text-slate-700'}`}
            onClick={() => chooseDue(undefined)}
          >
            {t('due.any')}
          </button>
          {DUE_FILTERS.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={due === value}
              className={`rounded-md border px-3 py-1 text-sm ${due === value ? 'bg-slate-900 text-white' : 'text-slate-700'}`}
              onClick={() => chooseDue(value)}
            >
              {t(`due.${value}`)}
            </button>
          ))}
        </div>

        <label className="flex flex-col gap-1 text-sm text-slate-700">
          {t('search.label')}
          <input
            type="search"
            className="rounded-md border px-3 py-2 text-sm"
            placeholder={t('search.placeholder')}
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
          />
        </label>
      </div>

      {tasks.isLoading ? <p className="text-sm text-slate-600">{t('loading')}</p> : null}
      {tasks.isError ? <p className="text-sm text-red-700">{t('error')}</p> : null}
      {tasks.isSuccess && items.length === 0 ? (
        <p className="text-sm text-slate-600">{t('empty')}</p>
      ) : null}

      <ul className="flex flex-col divide-y rounded-md border border-slate-200">
        {items.map((task, index) => (
          <li
            key={task.id}
            draggable
            onDragStart={() => setDraggingId(task.id)}
            onDragEnd={() => setDraggingId(null)}
            onDragOver={(event) => event.preventDefault()}
            onDrop={() => dropOn(task.id)}
            className="flex items-center gap-3 px-3 py-2"
          >
            <span aria-hidden="true" className="cursor-grab text-slate-400" title={t('drag')}>
              ⠿
            </span>
            <input
              type="checkbox"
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
              className="min-w-0 flex-1 truncate text-left text-sm text-slate-900 underline-offset-2 hover:underline"
              aria-label={t('openDetail', { title: task.title })}
              onClick={() => setDetailId(task.id)}
            >
              {task.title}
            </button>
            <span className="text-xs uppercase text-slate-500">{task.priority}</span>
            {task.dueDate ? <span className="text-xs text-slate-500">{task.dueDate}</span> : null}
            <button
              type="button"
              aria-label={t('moveUp', { title: task.title })}
              className="text-xs text-slate-500"
              disabled={index === 0 || reorder.isPending}
              onClick={() => move(index, -1)}
            >
              ↑
            </button>
            <button
              type="button"
              aria-label={t('moveDown', { title: task.title })}
              className="text-xs text-slate-500"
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
          <button
            type="button"
            className="rounded-md border px-3 py-1 disabled:opacity-50"
            disabled={page <= 1}
            onClick={() => setPage((value) => Math.max(1, value - 1))}
          >
            {t('pagination.previous')}
          </button>
          <span className="text-slate-600">
            {t('pagination.status', { page: meta.page, total: meta.totalPages })}
          </span>
          <button
            type="button"
            className="rounded-md border px-3 py-1 disabled:opacity-50"
            disabled={page >= meta.totalPages}
            onClick={() => setPage((value) => value + 1)}
          >
            {t('pagination.next')}
          </button>
        </nav>
      ) : null}

      {create.isError || update.isError || reorder.isError ? (
        <p className="text-sm text-red-700">{t('saveError')}</p>
      ) : null}

      {detailId ? (
        <section
          aria-label={t('detail.title')}
          className="flex flex-col gap-3 rounded-md border border-slate-200 p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-slate-900">{t('detail.title')}</h2>
            <button
              type="button"
              className="rounded-md border px-3 py-1 text-sm"
              onClick={() => setDetailId(null)}
            >
              {t('detail.close')}
            </button>
          </div>
          {detail.isLoading ? <p className="text-sm text-slate-600">{t('loading')}</p> : null}
          {detail.isError ? (
            <p role="alert" className="text-sm text-red-700">
              {t('error')}
            </p>
          ) : null}
          {detail.data ? (
            <>
              <p className="text-sm font-medium text-slate-900">{detail.data.task.title}</p>
              <dl className="grid grid-cols-2 gap-2 text-sm">
                <dt className="text-slate-600">{t('detail.productive')}</dt>
                <dd className="tabular-nums text-slate-900">
                  {Math.round(detail.data.task.productiveSecondsTotal / 60)} min
                </dd>
                <dt className="text-slate-600">{t('detail.estimate')}</dt>
                <dd className="tabular-nums text-slate-900">
                  {detail.data.task.estimatedMinutes
                    ? `${detail.data.task.estimatedMinutes} min`
                    : t('detail.noEstimate')}
                </dd>
              </dl>
              <h3 className="text-sm font-semibold text-slate-900">{t('detail.sessions')}</h3>
              {detail.data.sessions.length === 0 ? (
                <p className="text-sm text-slate-600">{t('detail.noSessions')}</p>
              ) : (
                <ul className="flex flex-col gap-1 text-sm text-slate-700">
                  {detail.data.sessions.map((session) => (
                    <li key={session.sessionId}>
                      {new Date(session.startedAt).toLocaleString()} ·{' '}
                      {Math.round(session.productiveSeconds / 60)} min
                    </li>
                  ))}
                </ul>
              )}
              <h3 className="text-sm font-semibold text-slate-900">{t('detail.blocks')}</h3>
              {detail.data.taskBlocks.length === 0 ? (
                <p className="text-sm text-slate-600">{t('detail.noBlocks')}</p>
              ) : (
                <ul className="flex flex-col gap-1 text-sm text-slate-700">
                  {detail.data.taskBlocks.map((block) => (
                    <li key={block.id}>
                      {new Date(block.startsAt).toLocaleString()} · {block.status}
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
