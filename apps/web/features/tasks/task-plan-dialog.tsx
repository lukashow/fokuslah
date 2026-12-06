'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { isApiError } from '@fokuslah/sdk';
import type { PlannedTaskSuggestion } from '@fokuslah/schemas';
import {
  FIXED_COMMITMENT_UPLOAD_MAX_BYTES,
  FIXED_COMMITMENT_UPLOAD_MAX_FILES,
  FIXED_COMMITMENT_UPLOAD_TYPES,
} from '@fokuslah/shared';
import { Icon, Input } from '@fokuslah/ui';
import { CheckboxItem, PillButton, Surface } from '@/components/design';
import { ModalOverlay, ModalPanel } from '@/components/motion/dashboard-motion';
import { useCreateTaskMutation, usePlanTasksMutation } from './hooks';

const ACCEPT = '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png';
const CONTEXT_MAX = 250;
type Phase = 'select' | 'review';

/** AI split of an assignment brief into tasks, with an editable review step. */
export function TaskPlanDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTranslations('tasks.plan');
  const tPriority = useTranslations('tasks.addForm.priorityValues');
  const tError = useTranslations('errors');
  const plan = usePlanTasksMutation();
  const create = useCreateTaskMutation();
  const [phase, setPhase] = useState<Phase>('select');
  const [files, setFiles] = useState<File[]>([]);
  const [context, setContext] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [tasks, setTasks] = useState<PlannedTaskSuggestion[]>([]);
  const [rationale, setRationale] = useState('');
  const [selected, setSelected] = useState<Set<number>>(new Set());

  if (!open) return null;

  const reset = () => {
    setPhase('select');
    setFiles([]);
    setContext('');
    setError(null);
    setTasks([]);
    setRationale('');
    setSelected(new Set());
  };
  const close = () => {
    if (plan.isPending || create.isPending) return;
    reset();
    onClose();
  };
  const code = (value: unknown) => (isApiError(value) ? value.error.code : null);
  const message = (value: unknown) => {
    const c = code(value);
    return c && tError.has(c) ? tError(c) : t('error');
  };

  const pickFiles = (picked: File[]) => {
    setError(null);
    const next = [...files, ...picked];
    if (next.length > FIXED_COMMITMENT_UPLOAD_MAX_FILES) {
      setError(t('maxFiles', { max: FIXED_COMMITMENT_UPLOAD_MAX_FILES }));
      return;
    }
    for (const file of picked) {
      if (file.size > FIXED_COMMITMENT_UPLOAD_MAX_BYTES) {
        setError(t('tooLarge', { megabytes: 1 }));
        return;
      }
      if (
        !FIXED_COMMITMENT_UPLOAD_TYPES.includes(
          file.type as (typeof FIXED_COMMITMENT_UPLOAD_TYPES)[number],
        )
      ) {
        setError(t('unsupported'));
        return;
      }
    }
    setFiles(next);
  };
  const removeFile = (index: number) =>
    setFiles((current) => current.filter((_, i) => i !== index));

  const run = async () => {
    if (!files.length || plan.isPending) return;
    setError(null);
    try {
      const result = await plan.mutateAsync({
        files,
        ...(context.trim() ? { context: context.trim() } : {}),
      });
      setTasks(result.tasks);
      setRationale(result.rationale);
      setSelected(new Set(result.tasks.map((_, index) => index)));
      setPhase('review');
    } catch (cause) {
      setError(message(cause));
    }
  };

  const toggle = (index: number, checked: boolean) =>
    setSelected((current) => {
      const next = new Set(current);
      if (checked) next.add(index);
      else next.delete(index);
      return next;
    });
  const allSelected = tasks.length > 0 && selected.size === tasks.length;

  const addSelected = async () => {
    if (!selected.size || create.isPending) return;
    setError(null);
    try {
      for (const index of [...selected].sort((a, b) => a - b)) {
        const task = tasks[index];
        if (!task) continue;
        await create.mutateAsync({
          title: task.title,
          priority: task.priority,
          dueDate: task.dueDate,
          estimatedMinutes: task.estimatedMinutes,
        });
      }
      reset();
      onClose();
    } catch (cause) {
      setError(message(cause));
    }
  };

  return (
    <ModalOverlay
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-plan-title"
      data-testid="task-plan-dialog"
      className="fixed inset-0 z-50 grid place-items-center bg-ink/60 p-4 backdrop-blur-sm"
    >
      <ModalPanel className="flex w-full max-w-2xl flex-col gap-4 rounded-tile bg-white p-6 dark:bg-[#1d1e24]">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <Icon name="sparkles" className="size-3.5" />
              {t('eyebrow')}
            </p>
            <h2
              id="task-plan-title"
              className="mt-1 text-2xl font-semibold tracking-tight text-ink dark:text-white"
            >
              {t('title')}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">{t('body')}</p>
          </div>
          <button
            type="button"
            aria-label={t('close')}
            onClick={close}
            className="grid size-8 place-items-center rounded-control text-muted-foreground hover:bg-black/5 dark:hover:bg-white/10"
          >
            <Icon name="x" className="size-4" />
          </button>
        </div>

        {phase === 'select' ? (
          <div className="grid gap-3">
            <label className="grid gap-2 text-sm font-medium text-ink dark:text-white">
              {t('selectFiles')}
              <Input
                type="file"
                multiple
                accept={ACCEPT}
                disabled={plan.isPending}
                onChange={(event) => {
                  pickFiles(Array.from(event.target.files ?? []));
                  event.currentTarget.value = '';
                }}
                className="h-auto cursor-pointer py-2 file:mr-3 file:rounded-full file:border-0 file:bg-ink file:px-4 file:py-2 file:text-sm file:font-medium file:text-white hover:file:brightness-110 dark:file:bg-white dark:file:text-ink"
              />
            </label>
            <p className="text-xs text-muted-foreground">
              {t('hint', { max: FIXED_COMMITMENT_UPLOAD_MAX_FILES })}
            </p>
            {files.length ? (
              <ul className="grid gap-1.5">
                {files.map((file, index) => (
                  <li
                    key={`${file.name}-${index}`}
                    className="flex items-center gap-2 rounded-control border border-black/10 px-3 py-2 text-sm dark:border-white/15"
                  >
                    <Icon name="upload" className="size-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1 truncate">{file.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {(file.size / 1024).toFixed(0)} KB
                    </span>
                    <button
                      type="button"
                      aria-label={t('removeFile', { name: file.name })}
                      onClick={() => removeFile(index)}
                      className="grid size-7 place-items-center rounded-control text-muted-foreground hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      <Icon name="x" className="size-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            <label className="grid gap-1.5 text-xs font-medium text-muted-foreground">
              {t('context')}
              <textarea
                value={context}
                onChange={(event) => setContext(event.target.value.slice(0, CONTEXT_MAX))}
                maxLength={CONTEXT_MAX}
                rows={3}
                placeholder={t('contextPlaceholder')}
                className="min-h-20 w-full resize-y rounded-control border border-black/10 bg-white/80 px-4 py-2.5 text-sm text-ink outline-none transition placeholder:text-muted-foreground focus:border-ink dark:border-white/15 dark:bg-white/10 dark:text-white dark:focus:border-white"
              />
              <span className="text-right text-[11px] font-normal text-muted-foreground">
                {t('contextCount', { count: context.length, max: CONTEXT_MAX })}
              </span>
            </label>
            <div className="flex justify-end">
              <PillButton onClick={() => void run()} disabled={!files.length || plan.isPending}>
                <Icon name="sparkles" className="size-4" />
                {plan.isPending ? t('planning') : t('plan')}
              </PillButton>
            </div>
          </div>
        ) : (
          <div className="grid gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-muted-foreground">{t('found', { count: tasks.length })}</p>
              <CheckboxItem
                id="task-plan-select-all"
                checked={allSelected}
                onCheckedChange={(checked) =>
                  setSelected(checked ? new Set(tasks.map((_, index) => index)) : new Set<number>())
                }
                label={t('selectAll')}
                className="px-2 py-1"
              />
            </div>
            {tasks.length === 0 ? (
              <Surface className="p-4 text-sm text-muted-foreground">{t('empty')}</Surface>
            ) : (
              <ul className="flex max-h-[40dvh] flex-col gap-1 overflow-y-auto">
                {tasks.map((task, index) => (
                  <li key={`${task.title}-${index}`}>
                    <CheckboxItem
                      id={`task-plan-${index}`}
                      checked={selected.has(index)}
                      onCheckedChange={(checked) => toggle(index, checked)}
                      ariaLabel={task.title}
                      label={
                        <span className="flex flex-col gap-0.5">
                          <span>{task.title}</span>
                          <span className="text-xs font-normal text-muted-foreground">
                            {tPriority(task.priority)} ·{' '}
                            {task.estimatedMinutes
                              ? t('minutes', { minutes: task.estimatedMinutes })
                              : t('noEstimate')}{' '}
                            · {task.dueDate ? t('due', { date: task.dueDate }) : t('noDueDate')}
                          </span>
                        </span>
                      }
                      className="items-start rounded-tile border border-black/10 px-3 dark:border-white/15"
                    />
                  </li>
                ))}
              </ul>
            )}
            <Surface className="max-h-48 overflow-y-auto p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t('rationaleTitle')}
              </p>
              <p className="mt-1 whitespace-pre-line text-sm text-ink dark:text-white">
                {rationale}
              </p>
            </Surface>
            <div className="flex flex-wrap justify-end gap-2">
              <PillButton variant="outline" onClick={() => setPhase('select')}>
                {t('back')}
              </PillButton>
              <PillButton
                onClick={() => void addSelected()}
                disabled={!selected.size || create.isPending}
              >
                {create.isPending ? t('adding') : t('addSelected', { count: selected.size })}
              </PillButton>
            </div>
          </div>
        )}

        {error ? (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {error}
          </p>
        ) : null}
      </ModalPanel>
    </ModalOverlay>
  );
}
