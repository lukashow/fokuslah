'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import type { Task } from '@fokuslah/schemas';
import { Input, NumberInput } from '@fokuslah/ui';
import { Badge, PillButton, SkeletonRows, Surface } from '@/components/design';
import { useDeleteTaskMutation, useTaskDetailQuery, useUpdateTaskMutation } from '@/features/tasks';
import { useDeleteTaskBlockMutation } from './hooks';

const ESTIMATE_MIN = 5;
const ESTIMATE_MAX = 600;

function TaskEditor({
  task,
  onSaved,
  onCancel,
}: {
  task: Task;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const t = useTranslations('calendar.panel');
  const tTasks = useTranslations('tasks.addForm');
  const update = useUpdateTaskMutation();
  const [title, setTitle] = useState(task.title);
  const [dueDate, setDueDate] = useState(task.dueDate ?? '');
  const [priority, setPriority] = useState(task.priority);
  const [estimate, setEstimate] = useState(
    task.estimatedMinutes === null ? '' : String(task.estimatedMinutes),
  );

  const parsed = Number.parseInt(estimate, 10);
  const estimateValid =
    estimate.trim().length === 0 ||
    (Number.isFinite(parsed) && parsed >= ESTIMATE_MIN && parsed <= ESTIMATE_MAX);

  const save = () => {
    if (!title.trim() || !estimateValid) return;
    update.mutate(
      {
        id: task.id,
        patch: {
          title: title.trim(),
          priority,
          dueDate: dueDate || null,
          estimatedMinutes: estimate.trim() ? parsed : null,
        },
      },
      { onSuccess: onSaved },
    );
  };

  return (
    <div className="flex flex-col gap-2">
      <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
        {t('editTitle')}
        <Input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={200} />
      </label>
      <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
        {t('editDueDate')}
        <Input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
      </label>
      <fieldset className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
        <legend>{t('editPriority')}</legend>
        <div className="flex flex-wrap gap-1.5">
          {(['LOW', 'MEDIUM', 'HIGH'] as const).map((value) => (
            <PillButton
              key={value}
              type="button"
              size="sm"
              variant={priority === value ? 'primary' : 'outline'}
              aria-pressed={priority === value}
              onClick={() => setPriority(value)}
            >
              {tTasks(`priorityValues.${value}`)}
            </PillButton>
          ))}
        </div>
      </fieldset>
      <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
        {t('editEstimate')}
        <NumberInput
          value={estimate}
          min={ESTIMATE_MIN}
          max={ESTIMATE_MAX}
          decrementLabel={t('decreaseEstimate')}
          incrementLabel={t('increaseEstimate')}
          onChange={(event) => setEstimate(event.target.value)}
          aria-invalid={!estimateValid}
        />
        {!estimateValid ? (
          <span className="text-red-600 dark:text-red-400">{t('editEstimateError')}</span>
        ) : null}
      </label>
      {update.isError ? (
        <p role="alert" className="text-xs text-red-600 dark:text-red-400">
          {t('saveError')}
        </p>
      ) : null}
      <div className="flex gap-2">
        <PillButton
          type="button"
          size="sm"
          disabled={update.isPending || !title.trim() || !estimateValid}
          onClick={save}
        >
          {update.isPending ? t('saving') : t('save')}
        </PillButton>
        <PillButton type="button" size="sm" variant="ghost" onClick={onCancel}>
          {t('cancelEdit')}
        </PillButton>
      </div>
    </div>
  );
}

/** Selected task detail and its planner actions, shown beside the calendar. */
export function TaskDetailsPanel({
  taskId,
  blockId,
  onClose,
}: {
  taskId: string;
  blockId?: string;
  onClose: () => void;
}) {
  const t = useTranslations('calendar.panel');
  const detail = useTaskDetailQuery(taskId);
  const removeBlock = useDeleteTaskBlockMutation();
  const deleteTask = useDeleteTaskMutation();
  const [editing, setEditing] = useState(false);

  return (
    <Surface variant="plain" className="flex flex-col gap-2" data-testid="calendar-selection">
      <div className="flex items-start justify-between gap-2">
        <h2 className="text-sm font-semibold text-ink dark:text-white">
          {detail.data?.task.title ?? t('taskDetails')}
        </h2>
        <Badge variant="lavender">{t('task')}</Badge>
      </div>
      {detail.isLoading ? <SkeletonRows count={2} /> : null}
      {detail.isError ? (
        <p role="alert" className="text-xs text-red-600 dark:text-red-400">
          {t('loadError')}
        </p>
      ) : null}
      {detail.data ? (
        editing ? (
          <TaskEditor
            task={detail.data.task}
            onSaved={() => setEditing(false)}
            onCancel={() => setEditing(false)}
          />
        ) : (
          <>
            <dl className="grid grid-cols-2 gap-1 text-xs">
              <dt className="text-muted-foreground">{t('priority')}</dt>
              <dd className="text-ink dark:text-white">{detail.data.task.priority}</dd>
              <dt className="text-muted-foreground">{t('dueDate')}</dt>
              <dd className="text-ink dark:text-white">
                {detail.data.task.dueDate ?? t('noDueDate')}
              </dd>
              <dt className="text-muted-foreground">{t('estimate')}</dt>
              <dd className="text-ink dark:text-white">
                {detail.data.task.estimatedMinutes
                  ? `${detail.data.task.estimatedMinutes} min`
                  : t('noEstimate')}
              </dd>
            </dl>
            <PillButton type="button" size="sm" variant="outline" onClick={() => setEditing(true)}>
              {t('edit')}
            </PillButton>
          </>
        )
      ) : null}
      <div className="flex flex-col gap-1.5">
        {blockId ? (
          <PillButton
            type="button"
            size="sm"
            variant="ghost"
            disabled={removeBlock.isPending}
            onClick={() => removeBlock.mutate(blockId, { onSuccess: onClose })}
          >
            {t('removeFromPlanner')}
          </PillButton>
        ) : null}
        <PillButton
          type="button"
          size="sm"
          variant="ghost"
          className="text-red-600 hover:text-red-700 dark:text-red-400"
          disabled={deleteTask.isPending}
          onClick={() => {
            if (!window.confirm(t('confirmDeleteTask'))) return;
            deleteTask.mutate(taskId, { onSuccess: onClose });
          }}
        >
          {t('deleteTask')}
        </PillButton>
        <PillButton type="button" size="sm" variant="ghost" onClick={onClose}>
          {t('close')}
        </PillButton>
      </div>
      {removeBlock.isError || deleteTask.isError ? (
        <p role="alert" className="text-xs text-red-600 dark:text-red-400">
          {t('actionError')}
        </p>
      ) : null}
    </Surface>
  );
}
