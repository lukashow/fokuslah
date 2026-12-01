'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Icon } from '@fokuslah/ui';
import { SESSION_MAX_TASKS } from '@fokuslah/shared';
import type { SessionTaskPanel } from '@fokuslah/schemas';

type PanelTask = SessionTaskPanel['selected'][number];
import {
  sessionErrorCode,
  useCompleteTaskMutation,
  useQuickAddSessionTaskMutation,
  useSessionTaskPanelQuery,
  useSetCurrentTaskMutation,
  useSetSessionTasksMutation,
} from './hooks';

interface NextPrompt {
  doneTitle: string;
  next: { id: string; title: string } | null;
}

export function SessionTaskPanel({
  sessionId,
  connectionId,
  currentTaskId,
}: {
  sessionId: string;
  connectionId?: string;
  currentTaskId: string | null;
}) {
  const t = useTranslations('focus.session.tasks');
  const tError = useTranslations('errors');
  const [open, setOpen] = useState(true);
  const [prompt, setPrompt] = useState<NextPrompt | null>(null);
  const [quickTitle, setQuickTitle] = useState('');
  const panel = useSessionTaskPanelQuery(sessionId);
  const setTasks = useSetSessionTasksMutation();
  const setCurrent = useSetCurrentTaskMutation();
  const complete = useCompleteTaskMutation();
  const quickAdd = useQuickAddSessionTaskMutation(sessionId);

  const selected = panel.data?.selected ?? [];
  const ids = selected.map((task) => task.id);
  const busy = setTasks.isPending || setCurrent.isPending || complete.isPending;
  const error = [
    panel.error,
    setTasks.error,
    setCurrent.error,
    complete.error,
    quickAdd.error,
  ].find(Boolean);

  const markDone = (task: PanelTask) => {
    complete.mutate(task.id, {
      onSuccess: () => {
        // BR-SES-18/BR-SES-21: a DONE task can no longer stay selected, so drop it
        // from the selection before prompting for the next task.
        const remaining = selected.filter((item) => item.id !== task.id && item.status !== 'DONE');
        const next = remaining[0] ?? null;
        setTasks.mutate(
          {
            id: sessionId,
            taskIds: remaining.map((item) => item.id),
            currentTaskId: next?.id ?? null,
            connectionId,
          },
          {
            onSuccess: () =>
              setPrompt({
                doneTitle: task.title,
                next: next ? { id: next.id, title: next.title } : null,
              }),
          },
        );
      },
    });
  };

  const useNext = () => {
    if (!prompt?.next) return;
    setCurrent.mutate(
      { id: sessionId, taskId: prompt.next.id, connectionId },
      { onSuccess: () => setPrompt(null) },
    );
  };

  const add = (task: PanelTask) => {
    if (ids.length >= SESSION_MAX_TASKS) return;
    setTasks.mutate({
      id: sessionId,
      taskIds: [...ids, task.id],
      currentTaskId: currentTaskId ?? task.id,
      connectionId,
    });
  };

  const remove = (taskId: string) => {
    const remaining = ids.filter((id) => id !== taskId);
    setTasks.mutate({
      id: sessionId,
      taskIds: remaining,
      currentTaskId: taskId === currentTaskId ? (remaining[0] ?? null) : currentTaskId,
      connectionId,
    });
  };

  return (
    <aside aria-label={t('title')} className="w-full lg:w-80">
      <button
        type="button"
        data-testid="task-panel-toggle"
        aria-expanded={open}
        aria-controls="session-task-panel"
        className="flex w-full items-center justify-between rounded-tile border border-black/10 dark:border-white/10 px-3 py-2 text-sm font-medium text-ink dark:text-white"
        onClick={() => setOpen((value) => !value)}
      >
        <span className="inline-flex items-center gap-2">
          <Icon name="list-check" className="size-4" />
          {open ? t('close') : t('open')}
        </span>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} className="size-4" />
      </button>

      {open ? (
        <div
          id="session-task-panel"
          className="mt-3 flex flex-col gap-4 rounded-tile border border-black/10 dark:border-white/10 p-3"
        >
          <section aria-labelledby="session-task-selected">
            <h2
              id="session-task-selected"
              className="text-sm font-semibold text-ink dark:text-white"
            >
              {t('selected')}
            </h2>
            {panel.isLoading ? (
              <p className="text-xs text-muted-foreground">{t('loading')}</p>
            ) : null}
            {selected.length === 0 && panel.isSuccess ? (
              <p className="text-xs text-muted-foreground">{t('empty')}</p>
            ) : null}
            <ul className="mt-2 flex flex-col gap-2">
              {selected.map((task) => {
                const current = task.id === currentTaskId;
                return (
                  <li
                    key={task.id}
                    className={`flex flex-wrap items-center gap-2 rounded-control px-2 py-1 ${current ? 'bg-black/5 dark:bg-white/10' : ''}`}
                  >
                    <button
                      type="button"
                      aria-current={current ? 'true' : undefined}
                      aria-label={t('makeCurrent', { title: task.title })}
                      className="min-w-0 flex-1 text-left text-sm text-ink dark:text-white"
                      disabled={busy || current}
                      onClick={() =>
                        setCurrent.mutate({ id: sessionId, taskId: task.id, connectionId })
                      }
                    >
                      {task.title}
                      {current ? (
                        <span className="ml-2 rounded bg-ink px-1.5 py-0.5 text-[10px] uppercase text-white">
                          {t('current')}
                        </span>
                      ) : null}
                    </button>
                    {current ? (
                      <label className="flex items-center gap-1 text-xs text-muted-foreground">
                        <input
                          type="checkbox"
                          aria-label={t('markDone', { title: task.title })}
                          disabled={busy || task.status === 'DONE'}
                          checked={task.status === 'DONE'}
                          onChange={() => markDone(task)}
                        />
                        {t('done')}
                      </label>
                    ) : null}
                    <button
                      type="button"
                      aria-label={t('remove', { title: task.title })}
                      className="rounded p-1 text-muted-foreground disabled:opacity-40"
                      disabled={busy || !connectionId}
                      onClick={() => remove(task.id)}
                    >
                      <Icon name="x" className="size-3" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          {ids.length < SESSION_MAX_TASKS ? (
            <section aria-labelledby="session-task-todo">
              <h2 id="session-task-todo" className="text-sm font-semibold text-ink dark:text-white">
                {t('todo')}
              </h2>
              {panel.data ? (
                <TaskAddList
                  data={panel.data}
                  busy={busy || !connectionId}
                  onAdd={add}
                  addLabel={(title) => t('add', { title })}
                />
              ) : null}
            </section>
          ) : (
            <p className="text-xs text-muted-foreground">{t('max')}</p>
          )}

          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              const title = quickTitle.trim();
              if (!title) return;
              quickAdd.mutate(title, { onSuccess: () => setQuickTitle('') });
            }}
          >
            <label className="sr-only" htmlFor="session-quick-add">
              {t('quickAdd.label')}
            </label>
            <input
              id="session-quick-add"
              className="flex-1 rounded-control border border-black/10 dark:border-white/15 px-2 py-1 text-sm"
              placeholder={t('quickAdd.placeholder')}
              value={quickTitle}
              onChange={(event) => setQuickTitle(event.target.value)}
              disabled={quickAdd.isPending}
            />
            <button
              type="submit"
              className="rounded-control border border-black/10 dark:border-white/15 px-2 py-1 text-xs font-medium disabled:opacity-50"
              disabled={quickAdd.isPending || quickTitle.trim().length === 0}
            >
              {t('quickAdd.submit')}
            </button>
          </form>

          {error ? (
            <p role="alert" className="text-xs text-red-600 dark:text-red-400">
              {tError.has(sessionErrorCode(error))
                ? tError(sessionErrorCode(error))
                : tError('GENERIC')}
            </p>
          ) : null}
        </div>
      ) : null}

      {prompt ? (
        <div
          role="alertdialog"
          aria-labelledby="next-task-prompt"
          className="mt-3 flex flex-col gap-2 rounded-control border border-black/10 dark:border-white/15 border-amber-300 bg-amber-50 p-3"
        >
          <p id="next-task-prompt" className="text-sm text-ink dark:text-white">
            {prompt.next
              ? t('prompt', { done: prompt.doneTitle, next: prompt.next.title })
              : t('promptNoNext', { done: prompt.doneTitle })}
          </p>
          <div className="flex flex-wrap gap-2">
            {prompt.next ? (
              <button
                type="button"
                className="rounded-control bg-ink px-3 py-1 text-xs font-medium text-white"
                disabled={setTasks.isPending}
                onClick={useNext}
              >
                {t('useNext')}
              </button>
            ) : null}
            <button
              type="button"
              className="rounded-control border border-black/10 dark:border-white/15 px-3 py-1 text-xs font-medium"
              onClick={() => setPrompt(null)}
            >
              {t('dismiss')}
            </button>
          </div>
        </div>
      ) : null}
    </aside>
  );
}

function TaskAddList({
  data,
  busy,
  onAdd,
  addLabel,
}: {
  data: SessionTaskPanel;
  busy: boolean;
  onAdd: (task: PanelTask) => void;
  addLabel: (title: string) => string;
}) {
  const rows = [...data.dueTodayOrOverdue, ...data.undated];
  if (rows.length === 0) return null;
  return (
    <ul className="mt-2 flex flex-col gap-1">
      {rows.map((task) => (
        <li key={task.id} className="flex items-center gap-2">
          <span className="flex-1 truncate text-sm text-ink/80 dark:text-white/80">
            {task.title}
          </span>
          {task.dueDate ? (
            <span className="text-xs text-muted-foreground">{task.dueDate}</span>
          ) : null}
          <button
            type="button"
            aria-label={addLabel(task.title)}
            className="rounded border p-1 text-muted-foreground disabled:opacity-40"
            disabled={busy}
            onClick={() => onAdd(task)}
          >
            <Icon name="plus" className="size-3" />
          </button>
        </li>
      ))}
    </ul>
  );
}
