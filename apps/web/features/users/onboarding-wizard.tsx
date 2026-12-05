'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  APP_ROUTES,
  GOAL_TARGET_MINUTE_BOUNDS,
  USER_CATEGORIES,
  type OnboardingStep,
} from '@fokuslah/shared';
import { NumberInput } from '@fokuslah/ui';
import { UpdateMeSchema } from '@fokuslah/schemas';
import { useRouter } from '@/i18n/navigation';
import { Badge, PillButton, Surface, PageSkeleton } from '@/components/design';
import { useMeQuery, useOnboardingStepMutation, useUpdateMeMutation } from './hooks';

const STEPS: OnboardingStep[] = ['CATEGORY', 'GOALS', 'WEEK', 'PERMISSIONS', 'FIRST_SESSION'];
const TONES = ['bg-lavender', 'bg-sky', 'bg-sage'] as const;

function DisplayNameStep() {
  const t = useTranslations('onboarding');
  const save = useUpdateMeMutation();
  const [name, setName] = useState('');
  const [invalid, setInvalid] = useState(false);
  return (
    <Surface className="mx-auto flex w-full max-w-xl flex-col gap-5">
      <div>
        <h1 className="text-3xl font-normal text-ink dark:text-white">{t('name.title')}</h1>
        <p id="onboarding-name-help" className="mt-1 text-sm text-muted-foreground">
          {t('name.body')}
        </p>
      </div>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const displayName = name.trim();
          if (!UpdateMeSchema.shape.displayName.safeParse(displayName).success) {
            setInvalid(true);
            return;
          }
          save.mutate({ displayName });
        }}
      >
        <label className="flex flex-col gap-2 text-sm font-medium">
          {t('name.label')}
          <input
            className="h-12 rounded-xl border border-border bg-background px-4 text-foreground"
            autoComplete="nickname"
            maxLength={50}
            required
            aria-invalid={invalid || undefined}
            aria-describedby={
              invalid ? 'onboarding-name-help onboarding-name-error' : 'onboarding-name-help'
            }
            value={name}
            disabled={save.isPending}
            onChange={(event) => {
              setName(event.target.value);
              setInvalid(false);
            }}
          />
        </label>
        {invalid ? (
          <p
            id="onboarding-name-error"
            role="alert"
            className="text-sm text-red-600 dark:text-red-400"
          >
            {t('name.invalid')}
          </p>
        ) : null}
        {save.isError ? <p role="alert">{t('saveError')}</p> : null}
        <PillButton type="submit" className="w-fit" disabled={save.isPending}>
          {t('next')}
        </PillButton>
      </form>
    </Surface>
  );
}

export function OnboardingWizard() {
  const t = useTranslations('onboarding');
  const router = useRouter();
  const me = useMeQuery();
  const step = useOnboardingStepMutation();
  const [index, setIndex] = useState<number | null>(null);
  const [goals, setGoals] = useState({ daily: 120, weekly: 600, monthly: 2400 });

  if (me.isLoading) return <PageSkeleton label={t('loading')} />;
  if (me.isError || !me.data)
    return <p className="text-sm text-red-600 dark:text-red-400">{t('error')}</p>;
  if (me.data.onboarding.displayNameRequired) return <DisplayNameStep />;
  if (me.data.onboarding.completed) {
    return (
      <Surface className="flex flex-col gap-4">
        <p className="text-sm text-muted-foreground">{t('completed')}</p>
        <PillButton className="w-fit" onClick={() => router.push(APP_ROUTES.DASHBOARD)}>
          {t('goToApp')}
        </PillButton>
      </Surface>
    );
  }

  const derived = STEPS.indexOf(me.data.onboarding.nextStep ?? 'CATEGORY');
  const current = index ?? Math.max(derived, 0);
  const currentStep = STEPS[current] ?? 'CATEGORY';
  const progress = Math.round(((current + 1) / STEPS.length) * 100);
  const submit = (input: Parameters<typeof step.mutate>[0], next = true) =>
    step.mutate(input, {
      onSuccess: (data) => {
        if (data.onboarding.completed) return;
        // Walk the visible stepper in order; optional steps can be skipped from their screen.
        if (next) setIndex(Math.min(current + 1, STEPS.length - 1));
      },
    });

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {t('progress', { current: current + 1, total: STEPS.length })}
          </p>
          <Badge variant="lavender">{progress}%</Badge>
        </div>
        <div className="h-1.5 overflow-hidden rounded-lg bg-black/5 dark:bg-white/10">
          <div
            className="h-full rounded-lg bg-ink dark:bg-white"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      <Surface className="flex flex-col gap-5">
        <div>
          <h1 className="text-3xl font-normal leading-tight tracking-tight text-ink dark:text-white sm:text-[34px]">
            {t('title')}
          </h1>
          <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
            {t(`step.${currentStep}.body`)}
          </p>
        </div>

        {currentStep === 'CATEGORY' ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {USER_CATEGORIES.map((category, position) => (
              <button
                key={category}
                type="button"
                className={`rounded-tile p-4 text-left text-ink transition hover:brightness-[0.98] disabled:opacity-50 ${TONES[position % TONES.length]}`}
                disabled={step.isPending}
                onClick={() => submit({ step: 'CATEGORY', data: { category } })}
              >
                <span className="text-sm font-semibold">{t(`category.${category}`)}</span>
              </button>
            ))}
          </div>
        ) : null}

        {currentStep === 'GOALS' ? (
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              submit({ step: 'GOALS', data: { goals } });
            }}
          >
            {(['daily', 'weekly', 'monthly'] as const).map((period) => (
              <label
                key={period}
                className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground"
              >
                {t(`goals.${period}`)}
                <NumberInput
                  min={
                    GOAL_TARGET_MINUTE_BOUNDS[
                      period.toUpperCase() as 'DAILY' | 'WEEKLY' | 'MONTHLY'
                    ].min
                  }
                  max={
                    GOAL_TARGET_MINUTE_BOUNDS[
                      period.toUpperCase() as 'DAILY' | 'WEEKLY' | 'MONTHLY'
                    ].max
                  }
                  step={5}
                  value={goals[period]}
                  aria-label={t(`goals.${period}`)}
                  decrementLabel={t(`goals.${period}Decrease`)}
                  incrementLabel={t(`goals.${period}Increase`)}
                  onChange={(event) =>
                    setGoals({ ...goals, [period]: Number(event.target.value) || 0 })
                  }
                />
              </label>
            ))}
            <div className="flex flex-wrap gap-3">
              {current > 0 ? (
                <PillButton variant="ghost" onClick={() => setIndex(current - 1)}>
                  {t('back')}
                </PillButton>
              ) : null}
              <PillButton type="submit" disabled={step.isPending}>
                {t('next')}
              </PillButton>
            </div>
          </form>
        ) : null}

        {currentStep === 'WEEK' ? (
          <div className="flex flex-col gap-3 rounded-tile bg-sky/60 p-4 text-sm text-ink dark:bg-white/5 dark:text-white">
            <p>{t('step.WEEK.note')}</p>
            <div className="flex flex-wrap gap-3">
              <PillButton variant="ghost" onClick={() => setIndex(current - 1)}>
                {t('back')}
              </PillButton>
              <PillButton variant="outline" onClick={() => router.push(APP_ROUTES.CALENDAR_SETUP)}>
                {t('openSetup')}
              </PillButton>
              <PillButton
                type="submit"
                disabled={step.isPending}
                onClick={() => submit({ step: 'WEEK', data: {} })}
              >
                {t('next')}
              </PillButton>
            </div>
          </div>
        ) : null}

        {currentStep === 'PERMISSIONS' ? (
          <div className="flex flex-col gap-3 rounded-tile bg-sky/60 p-4 text-sm text-ink dark:bg-white/5 dark:text-white">
            <p>{t(`step.PERMISSIONS.note`)}</p>
            <div className="flex flex-wrap gap-3">
              <PillButton variant="ghost" onClick={() => setIndex(current - 1)}>
                {t('back')}
              </PillButton>
              <PillButton
                variant="sage"
                disabled={step.isPending}
                onClick={() => submit({ step: 'PERMISSIONS', data: {} })}
              >
                {t('skip')}
              </PillButton>
            </div>
          </div>
        ) : null}

        {currentStep === 'FIRST_SESSION' ? (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-muted-foreground">{t('step.FIRST_SESSION.note')}</p>
            <PillButton
              className="w-fit"
              disabled={step.isPending}
              onClick={() => submit({ step: 'FIRST_SESSION' })}
            >
              {t('finish')}
            </PillButton>
          </div>
        ) : null}

        {step.isError ? (
          <p className="text-sm text-red-600 dark:text-red-400">{t('saveError')}</p>
        ) : null}
      </Surface>
    </div>
  );
}
