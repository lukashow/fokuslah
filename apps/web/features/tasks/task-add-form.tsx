'use client';

import { useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { TASK_PRIORITIES, type TaskPriority } from '@fokuslah/shared';
import { TASK_NOTES_MAX_LENGTH, type CreateTaskInput } from '@fokuslah/schemas';
import { Icon, NumberInput } from '@fokuslah/ui';
import { PillButton, Surface } from '@/components/design';
import { useCreateTaskMutation, useFillTaskMutation } from './hooks';
import { TaskPlanDialog } from './task-plan-dialog';

const ESTIMATE_MIN = 5;
const ESTIMATE_MAX = 600;

const inputClasses =
  'border border-black/10 bg-white/80 px-4 py-2 text-sm text-ink outline-none transition ' +
  'placeholder:text-muted-foreground focus:border-ink dark:border-white/15 dark:bg-white/10 dark:text-white ' +
  'dark:focus:border-white';

const fieldClasses = 'flex flex-col gap-1.5 text-xs font-medium text-muted-foreground';

/** FR-TLS-01: the right-column form that creates a task with optional fields. */
export function TaskAddForm() {
  const t = useTranslations('tasks.addForm');
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const draftRevision = useRef(0);
  const [priority, setPriority] = useState<TaskPriority>('MEDIUM');
  const [dueDate, setDueDate] = useState('');
  const [estimate, setEstimate] = useState('');
  const [fillError, setFillError] = useState(false);
  const create = useCreateTaskMutation();
  const fill = useFillTaskMutation();
  const [planOpen, setPlanOpen] = useState(false);

  const fillForMe = () => {
    const trimmed = title.trim();
    if (!trimmed || fill.isPending || create.isPending) return;
    const revision = draftRevision.current;
    const details = notes.trim();
    setFillError(false);
    fill.mutate(
      { title: trimmed, ...(details ? { notes: details } : {}) },
      {
        onSuccess: (result) => {
          if (revision !== draftRevision.current) return;
          setPriority(result.priority);
          setEstimate(String(result.estimatedMinutes));
        },
        onError: () => {
          if (revision === draftRevision.current) setFillError(true);
        },
      },
    );
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;
    draftRevision.current++;
    const details = notes.trim();
    const parsed = Number.parseInt(estimate, 10);
    const input: CreateTaskInput = {
      title: trimmed,
      ...(details ? { notes: details } : {}),
      priority,
      ...(dueDate ? { dueDate } : {}),
      ...(Number.isFinite(parsed) ? { estimatedMinutes: parsed } : {}),
    };
    create.mutate(input, {
      onSuccess: () => {
        setTitle('');
        setNotes('');
        setPriority('MEDIUM');
        setDueDate('');
        setEstimate('');
        setFillError(false);
      },
    });
  };

  const parsedEstimate = Number.parseInt(estimate, 10);
  const estimateValid =
    estimate.trim().length === 0 ||
    (Number.isFinite(parsedEstimate) &&
      parsedEstimate >= ESTIMATE_MIN &&
      parsedEstimate <= ESTIMATE_MAX);

  return (
    <Surface className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-medium text-ink dark:text-white">{t('title')}</h2>
        {/* Temporarily disabled the button as Ilmu crashes taking large context content */}
		{/* <PillButton variant="outline" size="sm" onClick={() => setPlanOpen(true)}>
          <Icon name="sparkles" className="size-4" />
          {t('plan.button')}
        </PillButton> */}
      </div>
      <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
        <label className={fieldClasses} htmlFor="add-title">
          {t('titleField')}
          <input
            id="add-title"
            className={`rounded-control ${inputClasses}`}
            placeholder={t('titlePlaceholder')}
            value={title}
            onChange={(event) => {
              draftRevision.current++;
              setTitle(event.target.value);
              setFillError(false);
            }}
            disabled={create.isPending}
            required
            maxLength={200}
          />
        </label>

        <div className={fieldClasses}>
          <label htmlFor="add-notes">{t('notesField')}</label>
          <textarea
            id="add-notes"
            className={`resize-y rounded-md ${inputClasses}`}
            rows={3}
            value={notes}
            onChange={(event) => {
              draftRevision.current++;
              setNotes(event.target.value);
              setFillError(false);
            }}
            disabled={create.isPending}
            maxLength={TASK_NOTES_MAX_LENGTH}
            aria-describedby="add-notes-hint"
          />
          <span id="add-notes-hint">{t('notesHint')}</span>
        </div>

        <label className={fieldClasses} htmlFor="add-due-date">
          {t('dueDate')}
          <input
            id="add-due-date"
            type="date"
            className={`rounded-control ${inputClasses}`}
            value={dueDate}
            onChange={(event) => setDueDate(event.target.value)}
            disabled={create.isPending}
          />
        </label>

        <fieldset className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
          <legend>{t('priority')}</legend>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap gap-2">
              {TASK_PRIORITIES.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={priority === value}
                  onClick={() => {
                    draftRevision.current++;
                    setPriority(value);
                  }}
                  className={
                    priority === value
                      ? 'rounded-control bg-ink px-3 py-1.5 text-xs font-medium text-white transition-colors'
                      : 'rounded-control bg-white/70 px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-ink dark:bg-white/10 dark:hover:text-white'
                  }
                >
                  {t(`priorityValues.${value}`)}
                </button>
              ))}
            </div>
            {title.trim().length > 0 ? (
              <PillButton
                type="button"
                size="sm"
                variant="outline"
                className="min-w-32 flex-1 gap-2"
                onClick={fillForMe}
                disabled={fill.isPending || create.isPending}
              >
                <Icon name="sparkles" className="size-4" />
                {fill.isPending ? t('fill.generating') : t('fill.button')}
              </PillButton>
            ) : null}
          </div>
          <span role="status" className="sr-only">
            {fill.isPending ? t('fill.generating') : ''}
          </span>
          {fillError ? (
            <p role="alert" className="text-xs text-red-600 dark:text-red-400">
              {t('fill.error')}
            </p>
          ) : null}
        </fieldset>

        <label className={fieldClasses} htmlFor="add-estimate">
          {t('estimate')}
          <NumberInput
            id="add-estimate"
            placeholder={t('estimatePlaceholder')}
            value={estimate}
            min={ESTIMATE_MIN}
            max={ESTIMATE_MAX}
            decrementLabel={t('estimateDecrease')}
            incrementLabel={t('estimateIncrease')}
            onChange={(event) => {
              draftRevision.current++;
              setEstimate(event.target.value);
            }}
            disabled={create.isPending}
            aria-invalid={!estimateValid}
          />
          {!estimateValid ? (
            <span className="text-red-600 dark:text-red-400">{t('estimateError')}</span>
          ) : null}
        </label>

        <PillButton
          type="submit"
          disabled={create.isPending || title.trim().length === 0 || !estimateValid}
        >
          {t('submit')}
        </PillButton>
        {create.isError ? (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {t('saveError')}
          </p>
        ) : null}
      </form>
      <TaskPlanDialog open={planOpen} onClose={() => setPlanOpen(false)} />
    </Surface>
  );
}
