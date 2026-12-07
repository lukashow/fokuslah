'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import type { UseFormRegisterReturn } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { z } from 'zod';
import { useTranslations } from 'next-intl';
import { AnimatePresence } from 'framer-motion';
import {
  DashboardZones,
  ModalOverlay,
  ModalPanel,
  SkeletonHandoff,
  Zone,
} from '@/components/motion/dashboard-motion';
import {
  APP_ROUTES,
  SCREEN_HEARTBEAT_SECONDS,
  SESSION_CATEGORIES,
  SESSION_MAX_TASKS,
  SESSION_TIMER_BOUNDS,
  TIMER_PRESET_CONFIG,
  TIMER_PRESETS,
  buildSessionDefaults,
  type TimerPreset,
} from '@fokuslah/shared';
import {
  DEFAULT_PREFERENCES,
  StartFocusSessionSchema,
  createStartFocusSessionSchema,
  type StartFocusSessionInput,
} from '@fokuslah/schemas';
import { useSearchParams } from 'next/navigation';
import { useRouter } from '@/i18n/navigation';
import {
  Icon,
  Input,
  NumberInput,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@fokuslah/ui';
import { PageSkeleton, PillButton } from '@/components/design';
import { useTasksQuery } from '@/features/tasks';
import { useBlockingSettings, useSaveBlockingSettings } from '@/features/enforcement/blocking-api';
import { useRealtimeSocket } from '@/providers/realtime-provider';
import { rememberHostSession } from './host-recovery';
import { BROWSER_ONLY_CONSENT_VERSION } from '@fokuslah/shared';
import { useScreenPreferences } from '@/features/screen-monitoring/api/screen-checks';
import { useScreenSetup } from '@/features/screen-monitoring/components/screen-setup';
import {
  FocusProctoringPanel,
  type ProctoringSelection,
} from './components/focus-proctoring-panel';
import { FocusSetupTasks } from './components/focus-setup-tasks';
import { readCustomTimerQuery } from './components/custom-timer';
import {
  sessionErrorCode,
  useActiveFocusSessionQuery,
  useEndFocusSessionMutation,
  useGenerateSessionDraftMutation,
  usePickSessionTasksMutation,
  useStartFocusSessionMutation,
} from './hooks';

/** focus-sessions §11: the browser test build allows a one-minute focus phase. */
const MIN_FOCUS_MINUTES =
  process.env.NEXT_PUBLIC_E2E_SHORT_TIMERS === '1' ? 1 : SESSION_TIMER_BOUNDS.focusMinutes.min;

const setupSchema =
  process.env.NEXT_PUBLIC_E2E_SHORT_TIMERS === '1'
    ? createStartFocusSessionSchema(1)
    : StartFocusSessionSchema;

type SetupValues = z.input<typeof setupSchema>;

export function FocusSetupForm() {
  const t = useTranslations('focus.setup');
  const tTimer = useTranslations('focus.setup.timer');
  const tError = useTranslations('errors');
  const router = useRouter();
  const searchParams = useSearchParams();
  const taskBlockId = searchParams.get('taskBlockId');
  const requestedTaskId = searchParams.get('task');
  const tasks = useTasksQuery('TODO');
  const start = useStartFocusSessionMutation();
  const generateDraft = useGenerateSessionDraftMutation();
  const pickTasks = usePickSessionTasksMutation();
  const active = useActiveFocusSessionQuery();
  const endSession = useEndFocusSessionMutation();
  const { connectionId } = useRealtimeSocket();
  const screen = useScreenSetup(connectionId);
  const preferences = useScreenPreferences();
  const blockingSettings = useBlockingSettings();
  const saveBlockingSettings = useSaveBlockingSettings();
  const savedHeartbeat = Math.min(
    preferences.data?.monitoringDefaults.screenHeartbeatSeconds ?? SCREEN_HEARTBEAT_SECONDS,
    SCREEN_HEARTBEAT_SECONDS,
  );
  const { register, handleSubmit, watch, getValues, setValue, formState } = useForm<
    SetupValues,
    unknown,
    StartFocusSessionInput
  >({
    resolver: zodResolver(setupSchema),
    defaultValues: {
      name: '',
      category: 'WORK',
      intendedActivity: '',
      timerConfig: { ...DEFAULT_PREFERENCES.focusDefaults },
      monitoringConfig: { ...DEFAULT_PREFERENCES.monitoringDefaults, components: [] },
      taskIds: [],
      currentTaskId: null,
    },
  });
  const initialized = useRef(false);
  const heartbeatDirty = formState.dirtyFields.monitoringConfig?.screenHeartbeatSeconds;
  useEffect(() => {
    if (savedHeartbeat !== undefined && !heartbeatDirty)
      setValue('monitoringConfig.screenHeartbeatSeconds', savedHeartbeat);
  }, [heartbeatDirty, savedHeartbeat, setValue]);

  // FR-SES-02: entering the tab while a session is already running asks the
  // visitor to continue it on this device or end it, instead of a dead start.
  // Only an ACTIVE row may block setup; a just-ended session can briefly survive
  // in a stale cache and must not keep the continue/end dialog open.
  const ongoing = active.data?.session?.status === 'ACTIVE' ? active.data.session : null;
  const [askedOngoing, setAskedOngoing] = useState(false);
  const showOngoingDialog =
    ongoing !== null && !askedOngoing && !start.isPending && !endSession.isPending;

  const continueOngoing = () => {
    if (!ongoing) return;
    setAskedOngoing(true);
    router.push(APP_ROUTES.FOCUS_SESSION(ongoing.id));
  };

  const endOngoing = () => {
    if (!ongoing) return;
    endSession.mutate(
      { id: ongoing.id, ...(connectionId ? { connectionId } : {}) },
      { onSuccess: () => setAskedOngoing(true) },
    );
  };

  const taskIds = watch('taskIds') ?? [];
  const currentTaskId = watch('currentTaskId');
  const timerConfig = watch('timerConfig');
  const categoryValue = watch('category');
  const preset = timerConfig.preset ?? 'CUSTOM';
  const timerPills: { value: TimerPreset | 'CUSTOM'; label: string }[] = [
    ...TIMER_PRESETS.map((value) => ({
      value,
      label: `${TIMER_PRESET_CONFIG[value].focusMinutes}/${TIMER_PRESET_CONFIG[value].shortBreakMinutes}`,
    })),
    { value: 'CUSTOM', label: t('timer.custom') },
  ];

  const [proctoring, setProctoring] = useState<ProctoringSelection>({
    mobileAppBlocking: false,
    components: [],
  });
  const blockingDirtyRef = useRef(false);
  const [faceReady, setFaceReady] = useState(false);
  const [faceChoice, setFaceChoice] = useState<boolean | null>(null);
  const cameraConsented = Boolean(preferences.data?.monitoringConsentAt);
  const effectiveProctoring = {
    ...proctoring,
    components:
      faceChoice === null && faceReady && cameraConsented
        ? [
            ...proctoring.components.filter((item) => item !== 'FACE' && item !== 'GAZE'),
            'FACE' as const,
          ]
        : proctoring.components,
  };
  useEffect(() => {
    const settings = blockingSettings.data;
    if (!settings) return;
    setProctoring((prev) => ({
      ...prev,
      mobileAppBlocking: blockingDirtyRef.current
        ? prev.mobileAppBlocking
        : Boolean(settings.androidFocusEnabled),
    }));
  }, [blockingSettings.data]);

  const handleProctoringChange = (next: ProctoringSelection) => {
    if (next.mobileAppBlocking !== proctoring.mobileAppBlocking) {
      blockingDirtyRef.current = true;
    }
    const hasFace = (value: ProctoringSelection) =>
      value.components.some((item) => item === 'FACE' || item === 'GAZE');
    const changedFace = hasFace(next) !== hasFace(effectiveProctoring);
    if (changedFace) setFaceChoice(hasFace(next));
    // Do not turn an automatic selection into a stored manual choice when
    // another card changes; permission loss must still remove that default.
    setProctoring({
      ...next,
      components:
        faceChoice === null && !changedFace
          ? next.components.filter((item) => item !== 'FACE' && item !== 'GAZE')
          : next.components,
    });
  };
  const [generateError, setGenerateError] = useState<'empty' | 'failed' | null>(null);
  const [pickError, setPickError] = useState(false);
  const [generatedFor, setGeneratedFor] = useState<string | null>(null);
  const generationRevision = useRef(0);

  const openTasks = useMemo(
    () =>
      (tasks.data?.items ?? []).filter((task) => task.status !== 'DONE' && task.status !== 'DRAFT'),
    [tasks.data],
  );
  const openTaskIds = useMemo(() => new Set(openTasks.map((task) => task.id)), [openTasks]);

  // Compare just the selected rows: unrelated background refetches do not invalidate a draft.
  const taskSignature = JSON.stringify(
    taskIds.map((id) => {
      const task = openTasks.find((candidate) => candidate.id === id);
      return [id, task?.title, task?.notes, task?.priority, task?.dueDate];
    }),
  );
  useLayoutEffect(() => {
    generationRevision.current++;
  }, [taskSignature]);
  const generated = generatedFor === taskSignature;

  const applyDefaults = (currentId: string | null, ids: string[]) => {
    const ordered = currentId ? [currentId, ...ids.filter((id) => id !== currentId)] : ids;
    const chosen = ordered
      .map((id) => openTasks.find((task) => task.id === id))
      .filter((task): task is NonNullable<typeof task> => Boolean(task))
      .map((task) => ({ id: task.id, title: task.title }));
    const defaults = buildSessionDefaults(chosen, []);
    if (!formState.dirtyFields.name) setValue('name', defaults.name);
    if (!formState.dirtyFields.intendedActivity) {
      setValue('intendedActivity', defaults.intendedActivity);
    }
    if (!formState.dirtyFields.category) setValue('category', defaults.category);
  };

  // Recommend the first open task once, and fill BR-SES-19 defaults without
  // overriding anything the user already edited.
  useEffect(() => {
    if (initialized.current || !tasks.isSuccess) return;
    initialized.current = true;
    // Dashboard "Custom" card: prefill the timer from the ?timer=custom query.
    const custom = readCustomTimerQuery(searchParams);
    if (custom) {
      setValue('timerConfig', {
        ...timerConfig,
        ...custom,
        preset: null,
      });
    }
    const requested = requestedTaskId
      ? openTasks.find((task) => task.id === requestedTaskId)
      : undefined;
    const first = requested ?? openTasks[0];
    if (first) {
      setValue('taskIds', [first.id], { shouldValidate: true });
      setValue('currentTaskId', first.id);
      applyDefaults(first.id, [first.id]);
    } else {
      if (!formState.dirtyFields.name) setValue('name', t('defaultName'));
      if (!formState.dirtyFields.intendedActivity) {
        setValue('intendedActivity', t('defaultActivity'));
      }
    }
  }, [tasks.isSuccess, openTasks.length]);

  // A task can leave TODO while this form is still mounted (for example after
  // completing it in a session). Drop those stale IDs so the visible selection,
  // the count and the submitted payload agree.
  useEffect(() => {
    if (!tasks.isSuccess) return;
    const next = taskIds.filter((id) => openTaskIds.has(id));
    const nextCurrent =
      currentTaskId && next.includes(currentTaskId) ? currentTaskId : (next[0] ?? null);
    if (next.length !== taskIds.length) {
      setValue('taskIds', next, { shouldValidate: true });
    }
    if (nextCurrent !== currentTaskId) {
      setValue('currentTaskId', nextCurrent);
    }
  }, [currentTaskId, openTaskIds, setValue, taskIds, tasks.isSuccess]);

  const toggleTask = (taskId: string, checked: boolean) => {
    generationRevision.current++;
    const next = checked
      ? [...taskIds, taskId].slice(0, SESSION_MAX_TASKS)
      : taskIds.filter((id) => id !== taskId);
    setGenerateError(null);
    setPickError(false);
    setGeneratedFor(null);
    setValue('taskIds', next, { shouldValidate: true });
    setValue('currentTaskId', next[0] ?? null);
    applyDefaults(next[0] ?? null, next);
  };

  const generateForMe = () => {
    if (generateDraft.isPending) return;
    if (taskIds.length === 0) {
      setGenerateError('empty');
      return;
    }
    const requestedIds = taskIds.join(',');
    const revision = generationRevision.current;
    const startValues = getValues(['name', 'category', 'intendedActivity']);
    setGeneratedFor(null);
    setGenerateError(null);
    generateDraft.mutate(taskIds, {
      onSuccess: (draft) => {
        if (
          generationRevision.current !== revision ||
          (getValues('taskIds') ?? []).join(',') !== requestedIds ||
          getValues(['name', 'category', 'intendedActivity']).some(
            (value, i) => value !== startValues[i],
          )
        )
          return;
        setValue('name', draft.name, { shouldDirty: true, shouldValidate: true });
        setValue('category', draft.category, { shouldDirty: true });
        setValue('intendedActivity', draft.description, { shouldDirty: true });
        setGeneratedFor(taskSignature);
      },
      onError: () => {
        if (
          generationRevision.current === revision &&
          (getValues('taskIds') ?? []).join(',') === requestedIds
        )
          setGenerateError('failed');
      },
    });
  };

  const helpMePick = () => {
    const candidates = openTasks.map((task) => task.id);
    if (candidates.length === 0) return;
    setPickError(false);
    pickTasks.mutate(candidates, {
      onSuccess: ({ taskIds: picked }) => {
        generationRevision.current++;
        setGenerateError(null);
        setGeneratedFor(null);
        setValue('taskIds', picked, { shouldValidate: true });
        setValue('currentTaskId', picked[0] ?? null);
        applyDefaults(picked[0] ?? null, picked);
      },
      onError: () => setPickError(true),
    });
  };

  // The drag order of the selected list is the order of working through them.
  const reorderSelected = (next: string[]) => {
    generationRevision.current++;
    setPickError(false);
    setGeneratedFor(null);
    setValue('taskIds', next, { shouldValidate: true });
    setValue('currentTaskId', next[0] ?? null);
    applyDefaults(next[0] ?? null, next);
  };

  const pickPreset = (value: TimerPreset | 'CUSTOM') => {
    if (value === 'CUSTOM') {
      setValue('timerConfig', { ...timerConfig, preset: null });
      return;
    }
    setValue('timerConfig', {
      ...timerConfig,
      ...TIMER_PRESET_CONFIG[value],
      preset: value,
    });
  };

  const submit = handleSubmit(async (values) => {
    if (
      screen.selected &&
      (preferences.isPending ||
        !screen.control.ready() ||
        !screen.control.lease.for(screen.control.owner, null))
    )
      return;
    const settings = blockingSettings.data;
    if (
      blockingDirtyRef.current &&
      settings?.androidFocusEnabled !== undefined &&
      proctoring.mobileAppBlocking !== settings.androidFocusEnabled
    ) {
      await saveBlockingSettings
        .mutateAsync({ androidFocusEnabled: proctoring.mobileAppBlocking })
        .catch(() => undefined);
    }
    const intended = values.intendedActivity?.trim();
    // Never send a task that disappeared from the open list. The API rejects
    // such selections with SESSION_TASK_INVALID.
    const selectedTaskIds = values.taskIds.filter((id) => openTaskIds.has(id));
    const input: StartFocusSessionInput = {
      ...values,
      taskIds: selectedTaskIds,
      name: values.name.trim(),
      intendedActivity: intended ? intended : null,
      monitoringConfig: {
        ...values.monitoringConfig,
        ...(!heartbeatDirty && savedHeartbeat !== undefined
          ? { screenHeartbeatSeconds: savedHeartbeat }
          : {}),
        ...(screen.browserOnly ? { browserOnlyConsentVersion: BROWSER_ONLY_CONSENT_VERSION } : {}),
        components: [
          ...effectiveProctoring.components.filter((component) => component !== 'SCREEN'),
          ...(screen.selected ? ['SCREEN' as const] : []),
        ],
      },
      // The first selected task (after drag reordering) is the current one.
      currentTaskId: selectedTaskIds[0] ?? null,
      ...(connectionId ? { connectionId } : {}),
      ...(taskBlockId ? { taskBlockId } : {}),
    };
    start.mutate(input, {
      onSuccess: (session) => {
        if (screen.selected) screen.control.lease.transfer(screen.control.owner, session.id);
        // FR-SES-11: this tab is the host; a reload resumes hosting from here.
        rememberHostSession(session.id);
        router.push(`${APP_ROUTES.FOCUS_SESSION(session.id)}?prepare=1`);
      },
    });
  });

  if (tasks.isError) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {t('error')}
        </p>
        <button
          type="button"
          className="rounded-control border border-black/10 dark:border-white/15 px-4 py-2 text-sm font-medium"
          onClick={() => void tasks.refetch()}
        >
          {t('retry')}
        </button>
      </div>
    );
  }

  const errorCode = start.isError ? sessionErrorCode(start.error) : null;

  return (
    <SkeletonHandoff loading={tasks.isLoading} skeleton={<PageSkeleton label={t('loading')} />}>
      <DashboardZones className="grid w-full items-start gap-6 xl:grid-cols-2">
        <Zone>
          <form
            className="flex w-full flex-col gap-6 rounded-card border border-white/80 bg-white/90 p-5 shadow-[0_8px_30px_rgb(0,0,0,0.03)] backdrop-blur-md dark:border-white/10 dark:bg-[#1d1e24]/90 sm:p-6"
            onSubmit={submit}
            noValidate
          >
            <header>
              <h1 className="text-3xl font-normal leading-tight tracking-tight text-ink dark:text-white sm:text-[34px]">
                {t('title')}
              </h1>
              <p className="text-xs text-muted-foreground sm:text-sm">{t('body')}</p>
            </header>

            <div className="flex flex-wrap items-center justify-start gap-3">
              <PillButton
                aria-describedby="session-ai-details-hint"
                type="button"
                size="sm"
                onClick={generateForMe}
                disabled={generateDraft.isPending}
                className="gap-2"
              >
                <Icon name="sparkles" className="size-4" />
                {generateDraft.isPending ? t('generate.generating') : t('generate.button')}
              </PillButton>
              <span role="status" className="sr-only">
                {generateDraft.isPending ? t('generate.generating') : ''}
              </span>
              {generated ? (
                <span
                  role="status"
                  className="flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400"
                >
                  <Icon name="circle-check" className="size-4" />
                  {t('generate.success')}
                </span>
              ) : null}
              <p id="session-ai-details-hint" className="basis-full text-xs text-muted-foreground">
                {t('generate.detailsHint')}
              </p>
            </div>

            <label className="flex flex-col gap-1 text-sm font-medium text-ink/80 dark:text-white/80">
              {t('name')}
              <Input {...register('name')} />
              {formState.errors.name ? (
                <span role="alert" className="text-xs text-red-600 dark:text-red-400">
                  {t('nameRequired')}
                </span>
              ) : null}
            </label>

            <div className="grid gap-4 lg:grid-cols-3">
              <label className="flex flex-col gap-1 text-sm font-medium text-ink/80 dark:text-white/80">
                {t('category')}
                <Select
                  value={categoryValue}
                  onValueChange={(value) =>
                    setValue('category', value as (typeof SESSION_CATEGORIES)[number])
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SESSION_CATEGORIES.map((category) => (
                      <SelectItem key={category} value={category}>
                        {t(`categories.${category}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>

              <fieldset className="flex flex-col gap-2 lg:col-span-2">
                <legend className="text-sm font-semibold text-ink dark:text-white">
                  {t('timer.label')}
                </legend>
                <div role="group" aria-label={t('timer.label')} className="flex flex-wrap gap-2">
                  {timerPills.map((pill) => {
                    const active = preset === pill.value;
                    return (
                      <PillButton
                        key={pill.value}
                        type="button"
                        size="sm"
                        variant={active ? 'primary' : 'outline'}
                        aria-pressed={active}
                        onClick={() => pickPreset(pill.value)}
                      >
                        {pill.label}
                      </PillButton>
                    );
                  })}
                </div>

                {preset === 'CUSTOM' ? (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    <NumberField
                      label={t('timer.focusMinutes')}
                      min={MIN_FOCUS_MINUTES}
                      max={SESSION_TIMER_BOUNDS.focusMinutes.max}
                      t={tTimer}
                      registration={register('timerConfig.focusMinutes', { valueAsNumber: true })}
                    />
                    <NumberField
                      label={t('timer.shortBreakMinutes')}
                      min={SESSION_TIMER_BOUNDS.shortBreakMinutes.min}
                      max={SESSION_TIMER_BOUNDS.shortBreakMinutes.max}
                      t={tTimer}
                      registration={register('timerConfig.shortBreakMinutes', {
                        valueAsNumber: true,
                      })}
                    />
                    <NumberField
                      label={t('timer.longBreakMinutes')}
                      min={SESSION_TIMER_BOUNDS.longBreakMinutes.min}
                      max={SESSION_TIMER_BOUNDS.longBreakMinutes.max}
                      t={tTimer}
                      registration={register('timerConfig.longBreakMinutes', {
                        valueAsNumber: true,
                      })}
                    />
                    <NumberField
                      label={t('timer.cyclesBeforeLongBreak')}
                      min={SESSION_TIMER_BOUNDS.cyclesBeforeLongBreak.min}
                      max={SESSION_TIMER_BOUNDS.cyclesBeforeLongBreak.max}
                      t={tTimer}
                      registration={register('timerConfig.cyclesBeforeLongBreak', {
                        valueAsNumber: true,
                      })}
                    />
                    <NumberField
                      label={t('timer.plannedCycles')}
                      min={SESSION_TIMER_BOUNDS.plannedCycles.min}
                      max={SESSION_TIMER_BOUNDS.plannedCycles.max}
                      t={tTimer}
                      registration={register('timerConfig.plannedCycles', { valueAsNumber: true })}
                    />
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    {t('timer.summary', {
                      focus: timerConfig.focusMinutes,
                      shortBreak: timerConfig.shortBreakMinutes,
                      cycles: timerConfig.plannedCycles,
                    })}
                  </p>
                )}
              </fieldset>
            </div>

            <label className="flex flex-col gap-1 text-sm font-medium text-ink/80 dark:text-white/80">
              {t('intendedActivity')}
              <textarea
                className="min-h-20 rounded-md border border-black/10 bg-white/80 px-4 py-2.5 text-ink outline-none focus:border-ink dark:border-white/15 dark:bg-white/10 dark:text-white dark:focus:border-white"
                placeholder={t('intendedActivityPlaceholder')}
                {...register('intendedActivity')}
              />
            </label>

            <fieldset className="flex flex-col gap-2">
              <legend className="text-sm font-semibold text-ink dark:text-white">
                {t('tasks.label')}
              </legend>
              <p className="text-xs text-muted-foreground">{t('tasks.hint')}</p>
              {openTasks.length > 1 ? (
                <div className="flex flex-wrap items-center gap-2">
                  <PillButton
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={helpMePick}
                    disabled={pickTasks.isPending}
                    className="gap-2"
                  >
                    <Icon name="sparkles" className="size-4" />
                    {pickTasks.isPending ? t('pick.generating') : t('pick.button')}
                  </PillButton>
                  {pickError ? (
                    <p role="alert" className="text-xs text-red-600 dark:text-red-400">
                      {t('pick.error')}
                    </p>
                  ) : null}
                </div>
              ) : null}
              {openTasks.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('tasks.empty')}</p>
              ) : (
                <FocusSetupTasks
                  tasks={openTasks}
                  selectedIds={taskIds}
                  max={SESSION_MAX_TASKS}
                  onToggle={toggleTask}
                  onReorder={reorderSelected}
                />
              )}
              {generateError === 'empty' ? (
                <p role="alert" className="text-xs text-red-600 dark:text-red-400">
                  {t('generate.noTasks')}
                </p>
              ) : null}
              {generateError === 'failed' ? (
                <p role="alert" className="text-xs text-red-600 dark:text-red-400">
                  {generateDraft.isError && tError.has(sessionErrorCode(generateDraft.error))
                    ? tError(sessionErrorCode(generateDraft.error))
                    : t('generate.error')}
                </p>
              ) : null}
            </fieldset>

            {errorCode ? (
              <p role="alert" className="text-sm text-red-600 dark:text-red-400">
                {tError.has(errorCode) ? tError(errorCode) : tError('GENERIC')}
              </p>
            ) : null}

            <div className="flex flex-wrap gap-3">
              <PillButton
                type="submit"
                size="sm"
                variant="primary"
                disabled={
                  start.isPending ||
                  screen.dialog ||
                  (screen.selected &&
                    (preferences.isPending || !screen.control.share || !screen.control.ready()))
                }
              >
                {start.isPending ? t('starting') : t('start')}
              </PillButton>
              <button
                type="button"
                className="rounded-control border border-black/10 dark:border-white/15 px-4 py-2 text-sm font-medium"
                onClick={() => router.push(APP_ROUTES.DASHBOARD)}
              >
                {t('cancel')}
              </button>
            </div>

            <AnimatePresence>
              {showOngoingDialog && ongoing ? (
                <ModalOverlay
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="ongoing-session-title"
                  className="fixed inset-0 z-50 grid place-items-center bg-ink/40 bg-blur-sm p-4"
                >
                  <ModalPanel className="flex w-full max-w-sm flex-col gap-3 rounded-tile bg-white p-5 dark:bg-[#1d1e24]">
                    <h2
                      id="ongoing-session-title"
                      className="text-lg font-semibold text-ink dark:text-white"
                    >
                      {t('ongoingTitle')}
                    </h2>
                    <p className="text-sm text-muted-foreground">
                      {t('ongoingBody', { name: ongoing.name })}
                    </p>
                    <div className="flex flex-wrap justify-end gap-2">
                      <button
                        type="button"
                        className="rounded-control border border-black/10 dark:border-white/15 px-4 py-2 text-sm font-medium disabled:opacity-50"
                        disabled={endSession.isPending}
                        onClick={endOngoing}
                        data-testid="ongoing-end"
                      >
                        {endSession.isPending ? t('ongoingDismissing') : t('ongoingEnd')}
                      </button>
                      <button
                        type="button"
                        className="rounded-control bg-ink px-4 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-white dark:text-ink"
                        onClick={continueOngoing}
                        data-testid="ongoing-continue"
                      >
                        {t('ongoingContinue')}
                      </button>
                    </div>
                  </ModalPanel>
                </ModalOverlay>
              ) : null}
            </AnimatePresence>
          </form>
        </Zone>

        <Zone>
          <FocusProctoringPanel
            selection={effectiveProctoring}
            cameraConsented={cameraConsented}
            onFaceReadyChange={setFaceReady}
            onSelectionChange={handleProctoringChange}
            screen={screen}
          />
        </Zone>
      </DashboardZones>
    </SkeletonHandoff>
  );
}

function NumberField({
  label,
  min,
  max,
  t,
  registration,
}: {
  label: string;
  min: number;
  max: number;
  /** Translations for the stepper buttons ("Decrease {field}"/"Increase {field}"). */
  t: (key: string, values: { field: string }) => string;
  registration: UseFormRegisterReturn;
}) {
  return (
    <label className="flex flex-col gap-1 text-xs font-medium text-ink/80 dark:text-white/80">
      {label}
      <NumberInput
        min={min}
        max={max}
        decrementLabel={t('decrease', { field: label })}
        incrementLabel={t('increase', { field: label })}
        {...registration}
      />
    </label>
  );
}
