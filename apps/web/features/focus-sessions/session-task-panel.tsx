'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Icon, Input } from '@fokuslah/ui';
import { cn } from '@fokuslah/ui/lib/utils';
import { TodoCheckboxItem } from '@/components/design';
import { SkeletonRows } from '@/components/design/skeleton';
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
  const [prompt, setPrompt] = useState<NextPrompt | null>(null);
  const [quickTitle, setQuickTitle] = useState('');
  const [draggingId, setDraggingId] = useState<string | null>(null);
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

  const dropOn = (targetId: string) => {
    if (!draggingId || draggingId === targetId) return;
    const next = [...ids];
    const from = next.indexOf(draggingId);
    const to = next.indexOf(targetId);
    if (from < 0 || to < 0) return;
    next.splice(from, 1);
    next.splice(to, 0, draggingId);
    setDraggingId(null);
    setTasks.mutate({ id: sessionId, taskIds: next, currentTaskId, connectionId });
  };

  return (
    <aside aria-label={t('title')} className="w-full">
      <div id="session-task-panel" className="flex flex-col gap-4">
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
          <Input
            id="session-quick-add"
            variant="compact"
            className="min-w-0 flex-1"
            placeholder={t('quickAdd.placeholder')}
            value={quickTitle}
            onChange={(event) => setQuickTitle(event.target.value)}
            disabled={quickAdd.isPending}
          />
          <button
            type="submit"
            className="shrink-0 rounded-control border border-black/10 px-3 py-1.5 text-xs font-medium disabled:opacity-50 dark:border-white/15"
            disabled={quickAdd.isPending || quickTitle.trim().length === 0}
          >
            {t('quickAdd.submit')}
          </button>
        </form>

        <section aria-labelledby="session-task-selected">
          <h2 id="session-task-selected" className="text-sm font-semibold text-ink dark:text-white">
            {t('selected')}
          </h2>
          {panel.isLoading ? <SkeletonRows count={3} /> : null}
          {selected.length === 0 && panel.isSuccess ? (
            <p className="text-xs text-muted-foreground">{t('empty')}</p>
          ) : null}
          <ul className="mt-2 flex flex-col divide-y divide-black/5 rounded-tile border border-black/10 dark:divide-white/10 dark:border-white/10">
            {selected.map((task) => {
              const current = task.id === currentTaskId;
              return (
                <li
                  key={task.id}
                  draggable={Boolean(connectionId) && !busy}
                  onDragStart={() => setDraggingId(task.id)}
                  onDragEnd={() => setDraggingId(null)}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={() => dropOn(task.id)}
                  className={cn('flex items-center gap-2', draggingId === task.id && 'opacity-60')}
                >
                  <TodoCheckboxItem
                    checked={task.status === 'DONE'}
                    disabled={busy}
                    ariaLabel={t('markDone', { title: task.title })}
                    onCheckedChange={() => markDone(task)}
                    className="w-full"
                    label={
                      <button
                        type="button"
                        aria-current={current ? 'true' : undefined}
                        aria-label={t('makeCurrent', { title: task.title })}
                        className="text-left underline-offset-2 hover:underline disabled:no-underline"
                        disabled={busy || current}
                        onClick={() =>
                          setCurrent.mutate({ id: sessionId, taskId: task.id, connectionId })
                        }
                      >
                        {task.title}
                        {current ? (
                          <span className="ml-2 rounded bg-ink px-1.5 py-0.5 text-[10px] uppercase text-white dark:bg-white dark:text-ink">
                            {t('current')}
                          </span>
                        ) : null}
                      </button>
                    }
                  >
                    <span
                      aria-hidden="true"
                      title={t('drag')}
                      className="cursor-grab text-base leading-none text-muted-foreground"
                    >
                      ⠿
                    </span>
                    <button
                      type="button"
                      aria-label={t('remove', { title: task.title })}
                      className="rounded p-1 text-muted-foreground disabled:opacity-40"
                      disabled={busy || !connectionId}
                      onClick={() => remove(task.id)}
                    >
                      <Icon name="x" className="size-3" />
                    </button>
                  </TodoCheckboxItem>
                </li>
              );
            })}
          </ul>
        </section>

        {error ? (
          <p role="alert" className="text-xs text-red-600 dark:text-red-400">
            {tError.has(sessionErrorCode(error))
              ? tError(sessionErrorCode(error))
              : tError('GENERIC')}
          </p>
        ) : null}
      </div>

      {prompt ? (
        <div
          role="alertdialog"
          aria-labelledby="next-task-prompt"
          className="mt-3 flex flex-col gap-2 rounded-lg border border-black/10 dark:border-white/15 bg-amber-50 p-3"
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
    <ul className="mt-2 flex flex-col divide-y divide-black/5 rounded-tile border border-black/10 dark:divide-white/10 dark:border-white/10">
      {rows.map((task) => (
        <li key={task.id} className="flex items-center gap-3 px-4 py-2">
          <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink dark:text-white">
            {task.title}
          </span>
          {task.dueDate ? (
            <span className="text-xs text-muted-foreground">{task.dueDate}</span>
          ) : null}
          <button
            type="button"
            aria-label={addLabel(task.title)}
            className="grid size-6 shrink-0 place-items-center rounded-control text-muted-foreground hover:bg-black/5 disabled:opacity-40 dark:hover:bg-white/10"
            disabled={busy}
            onClick={() => onAdd(task)}
          >
            <Icon name="plus" className="size-3.5" />
          </button>
        </li>
      ))}
    </ul>
  );
}
