'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { APP_ROUTES, USER_CATEGORIES, type OnboardingStep } from '@fokuslah/shared';
import { useRouter } from '@/i18n/navigation';
import { LogoutButton } from '@/features/auth/logout-button';
import { useMeQuery, useOnboardingStepMutation } from './hooks';

const STEPS: OnboardingStep[] = ['CATEGORY', 'GOALS', 'WEEK', 'PERMISSIONS', 'FIRST_SESSION'];

export function OnboardingWizard() {
  const t = useTranslations('onboarding');
  const router = useRouter();
  const me = useMeQuery();
  const step = useOnboardingStepMutation();
  const [index, setIndex] = useState<number | null>(null);
  const [goals, setGoals] = useState({ daily: 120, weekly: 600, monthly: 2400 });

  if (me.isLoading) return <p className="text-sm text-slate-600">{t('loading')}</p>;
  if (me.isError || !me.data) return <p className="text-sm text-red-700">{t('error')}</p>;
  if (me.data.onboarding.completed) {
    return (
      <div className="flex flex-col gap-4">
        <p className="text-sm text-slate-600">{t('completed')}</p>
        <button
          type="button"
          className="w-fit rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white"
          onClick={() => router.push(APP_ROUTES.DASHBOARD)}
        >
          {t('goToApp')}
        </button>
      </div>
    );
  }

  const derived = STEPS.indexOf(me.data.onboarding.nextStep ?? 'CATEGORY');
  const current = index ?? Math.max(derived, 0);
  const currentStep = STEPS[current] ?? 'CATEGORY';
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
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
          {t('progress', { current: current + 1, total: STEPS.length })}
        </p>
        <LogoutButton />
      </div>
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">{t('title')}</h1>
        <p className="text-sm text-slate-600">{t(`step.${currentStep}.body`)}</p>
      </div>

      {currentStep === 'CATEGORY' ? (
        <div className="flex flex-wrap gap-3">
          {USER_CATEGORIES.map((category) => (
            <button
              key={category}
              type="button"
              className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium hover:bg-slate-50"
              disabled={step.isPending}
              onClick={() => submit({ step: 'CATEGORY', data: { category } })}
            >
              {t(`category.${category}`)}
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
            <label key={period} className="flex flex-col gap-1 text-sm font-medium text-slate-700">
              {t(`goals.${period}`)}
              <input
                type="number"
                min={1}
                className="rounded-md border px-3 py-2 text-sm"
                value={goals[period]}
                onChange={(event) =>
                  setGoals({ ...goals, [period]: Number(event.target.value) || 0 })
                }
              />
            </label>
          ))}
          <div className="flex gap-3">
            {current > 0 ? (
              <button
                type="button"
                className="text-sm text-slate-600"
                onClick={() => setIndex(current - 1)}
              >
                {t('back')}
              </button>
            ) : null}
            <button
              type="submit"
              className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white"
              disabled={step.isPending}
            >
              {t('next')}
            </button>
          </div>
        </form>
      ) : null}

      {currentStep === 'WEEK' || currentStep === 'PERMISSIONS' ? (
        <div className="flex flex-col gap-3 rounded-md border border-slate-200 p-4 text-sm text-slate-600">
          <p>{t(`step.${currentStep}.note`)}</p>
          <div className="flex gap-3">
            <button
              type="button"
              className="text-sm text-slate-600"
              onClick={() => setIndex(current - 1)}
            >
              {t('back')}
            </button>
            <button
              type="button"
              className="w-fit rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white"
              disabled={step.isPending}
              onClick={() => submit({ step: currentStep, data: {} })}
            >
              {t('skip')}
            </button>
          </div>
        </div>
      ) : null}

      {currentStep === 'FIRST_SESSION' ? (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-slate-600">{t('step.FIRST_SESSION.note')}</p>
          <button
            type="button"
            className="w-fit rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white"
            disabled={step.isPending}
            onClick={() => submit({ step: 'FIRST_SESSION' })}
          >
            {t('finish')}
          </button>
        </div>
      ) : null}

      {step.isError ? <p className="text-sm text-red-700">{t('saveError')}</p> : null}
    </div>
  );
}
