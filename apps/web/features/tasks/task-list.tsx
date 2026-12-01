'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import type { TaskListQuery } from '@fokuslah/schemas';
import {
  useCreateTaskMutation,
  useReorderTasksMutation,
  useTasksQuery,
  useUpdateTaskMutation,
} from './hooks';

const FILTERS: { key: 'open' | 'done'; status?: TaskListQuery['status'] }[] = [
  { key: 'open' },
  { key: 'done', status: 'DONE' },
];

export function TaskList() {
  const t = useTranslations('tasks');
  const [filter, setFilter] = useState<'open' | 'done'>('open');
  const [title, setTitle] = useState('');
  const tasks = useTasksQuery(FILTERS.find((item) => item.key === filter)?.status);
  const create = useCreateTaskMutation();
  const update = useUpdateTaskMutation();
  const reorder = useReorderTasksMutation();

  const items = tasks.data?.items ?? [];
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

      <div role="group" aria-label={t('filters.label')} className="flex gap-2">
        {FILTERS.map((item) => (
          <button
            key={item.key}
            type="button"
            aria-pressed={filter === item.key}
            className={`rounded-md border px-3 py-1 text-sm ${filter === item.key ? 'bg-slate-900 text-white' : 'text-slate-700'}`}
            onClick={() => setFilter(item.key)}
          >
            {t(`filters.${item.key}`)}
          </button>
        ))}
      </div>

      {tasks.isLoading ? <p className="text-sm text-slate-600">{t('loading')}</p> : null}
      {tasks.isError ? <p className="text-sm text-red-700">{t('error')}</p> : null}
      {tasks.isSuccess && items.length === 0 ? (
        <p className="text-sm text-slate-600">{t('empty')}</p>
      ) : null}

      <ul className="flex flex-col divide-y rounded-md border border-slate-200">
        {items.map((task, index) => (
          <li key={task.id} className="flex items-center gap-3 px-3 py-2">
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
            <span className="flex-1 text-sm text-slate-900">{task.title}</span>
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

      {create.isError || update.isError || reorder.isError ? (
        <p className="text-sm text-red-700">{t('saveError')}</p>
      ) : null}
    </div>
  );
}
