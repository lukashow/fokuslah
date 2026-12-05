'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import type { Task } from '@fokuslah/schemas';
import { CheckboxItem } from '@/components/design';
import { cn } from '@fokuslah/ui/lib/utils';
import { Icon } from '@fokuslah/ui';

export type SetupTask = Pick<Task, 'id' | 'title' | 'priority' | 'dueDate'>;

const PRIORITY_RANK: Record<SetupTask['priority'], number> = { HIGH: 0, MEDIUM: 1, LOW: 2 };

export function isOverdue(
  dueDate: string | null,
  today = new Date().toLocaleDateString('en-CA'),
): boolean {
  return Boolean(dueDate && dueDate < today);
}

/** Available tasks sort by deadline (undated last), then priority, then title. */
export function sortAvailableTasks(tasks: readonly SetupTask[]): SetupTask[] {
  return [...tasks].sort((a, b) => {
    if (a.dueDate !== b.dueDate) {
      if (!a.dueDate) return 1;
      if (!b.dueDate) return -1;
      return a.dueDate.localeCompare(b.dueDate);
    }
    const byPriority = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
    return byPriority !== 0 ? byPriority : a.title.localeCompare(b.title);
  });
}

function TaskMeta({ task }: { task: SetupTask }) {
  const overdue = isOverdue(task.dueDate);
  return (
    <span className="flex shrink-0 items-center gap-1.5 text-xs">
      <span className="font-semibold uppercase tracking-wide text-ink dark:text-white">
        {task.priority}
      </span>
      <span aria-hidden="true" className="text-muted-foreground">
        ·
      </span>
      <span
        className={cn(
          'tabular-nums',
          overdue ? 'font-medium text-red-600 dark:text-red-400' : 'text-muted-foreground',
        )}
      >
        {task.dueDate ?? '—'}
      </span>
    </span>
  );
}

/**
 * The focus setup task picker: selected tasks stay on top in working order
 * (drag to reorder) and the remaining tasks sit below, sorted by deadline.
 */
export function FocusSetupTasks({
  tasks,
  selectedIds,
  max,
  disabled,
  onToggle,
  onReorder,
}: {
  tasks: readonly SetupTask[];
  selectedIds: readonly string[];
  max: number;
  disabled?: boolean;
  onToggle: (taskId: string, selected: boolean) => void;
  onReorder: (nextIds: string[]) => void;
}) {
  const t = useTranslations('focus.setup.tasks');
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const byId = new Map(tasks.map((task) => [task.id, task]));
  const selectedSet = new Set(selectedIds);
  const selected = selectedIds
    .map((id) => byId.get(id))
    .filter((task): task is SetupTask => Boolean(task));
  const available = sortAvailableTasks(tasks.filter((task) => !selectedSet.has(task.id)));
  const atLimit = selectedIds.length >= max;

  const dropOn = (targetId: string) => {
    if (!draggingId || draggingId === targetId) return;
    const next = [...selectedIds];
    const from = next.indexOf(draggingId);
    const to = next.indexOf(targetId);
    if (from < 0 || to < 0) return;
    next.splice(from, 1);
    next.splice(to, 0, draggingId);
    setDraggingId(null);
    onReorder(next);
  };

  // Keyboard fallback for drag reordering.
  const move = (taskId: string, direction: -1 | 1) => {
    const index = selectedIds.indexOf(taskId);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= selectedIds.length) return;
    const next = [...selectedIds];
    next.splice(index, 1);
    next.splice(target, 0, taskId);
    onReorder(next);
  };

  return (
    <div className="flex flex-col gap-4">
      <section className="flex flex-col gap-1.5">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {t('selected')}
        </h3>
        {selected.length === 0 ? (
          <p className="px-1 text-sm text-muted-foreground">{t('selectedEmpty')}</p>
        ) : (
          <ul
            data-list="selected"
            className="flex flex-col divide-y divide-black/5 rounded-tile border border-black/10 dark:divide-white/10 dark:border-white/10"
          >
            {selected.map((task, index) => {
              const inputId = `selected-task-${task.id}`;
              return (
                <li
                  key={task.id}
                  draggable
                  onDragStart={() => setDraggingId(task.id)}
                  onDragEnd={() => setDraggingId(null)}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={() => dropOn(task.id)}
                  className={cn(
                    'flex cursor-grab items-center gap-2',
                    draggingId === task.id && 'opacity-60',
                  )}
                >
                  <CheckboxItem
                    id={inputId}
                    checked
                    disabled={disabled}
                    className="w-full"
                    onCheckedChange={() => onToggle(task.id, false)}
                    ariaLabel={t('deselect', { title: task.title })}
                    label={
                      <label htmlFor={inputId} className="text-left">
                        {task.title}
                      </label>
                    }
                  >
                    <TaskMeta task={task} />
                    <span className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        aria-label={t('moveUp', { title: task.title })}
                        disabled={index === 0 || disabled}
                        onClick={() => move(task.id, -1)}
                        className="grid size-6 place-items-center rounded-control text-muted-foreground hover:bg-black/5 disabled:opacity-30 dark:hover:bg-white/10"
                      >
                        <Icon name="chevron-up" className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={t('moveDown', { title: task.title })}
                        disabled={index === selected.length - 1 || disabled}
                        onClick={() => move(task.id, 1)}
                        className="grid size-6 place-items-center rounded-control text-muted-foreground hover:bg-black/5 disabled:opacity-30 dark:hover:bg-white/10"
                      >
                        <Icon name="chevron-down" className="size-3.5" />
                      </button>
                    </span>
                    <span
                      aria-hidden="true"
                      title={t('reorder')}
                      className="cursor-grab text-base leading-none text-muted-foreground"
                    >
                      ⠿
                    </span>
                  </CheckboxItem>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-1.5">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {t('available')}
        </h3>
        {available.length === 0 ? (
          <p className="px-1 text-sm text-muted-foreground">{t('availableEmpty')}</p>
        ) : (
          <ul
            data-list="available"
            className="flex flex-col divide-y divide-black/5 rounded-tile border border-black/10 dark:divide-white/10 dark:border-white/10"
          >
            {available.map((task) => {
              const inputId = `available-task-${task.id}`;
              return (
                <li key={task.id} className="flex items-center gap-2">
                  <CheckboxItem
                    id={inputId}
                    checked={false}
                    disabled={disabled || atLimit}
                    className="w-full"
                    onCheckedChange={() => onToggle(task.id, true)}
                    ariaLabel={t('select', { title: task.title })}
                    label={
                      <label htmlFor={inputId} className="text-left">
                        {task.title}
                      </label>
                    }
                  >
                    <TaskMeta task={task} />
                  </CheckboxItem>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <p className="flex items-center gap-1 text-xs text-muted-foreground">
        <Icon name="list-check" className="size-3.5" />
        {atLimit ? t('max') : t('count', { count: selectedIds.length })}
      </p>
    </div>
  );
}
