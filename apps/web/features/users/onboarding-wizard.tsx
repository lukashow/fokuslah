'use client';

import { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useTranslations } from 'next-intl';
import {
  APP_ROUTES,
  GOAL_TARGET_MINUTE_BOUNDS,
  type FocusAim,
  type OnboardingStep,
  type UserCategory,
  type Weekday,
} from '@fokuslah/shared';
import { useRouter } from '@/i18n/navigation';
import { PageSkeleton, PillButton, Surface } from '@/components/design';
import { useAvailabilityQuery, useReplaceAvailabilityMutation } from '@/features/calendar/hooks';
import { useDevicesQuery } from '@/features/devices';
import { findAvailabilityOverlaps } from '@/features/calendar/availability';
import { TOUR_PENDING_KEY, resetSeenTours } from '@/features/dashboard-tour/guided-tour';
import { useGoalsQuery, useMeQuery, useOnboardingStepMutation } from './hooks';
import { OnboardingHeader } from './onboarding/onboarding-header';
import { WelcomeStep } from './onboarding/welcome-step';
import { GoalsStep } from './onboarding/goals-step';
import { ScheduleStep } from './onboarding/schedule-step';
import { EcosystemStep } from './onboarding/ecosystem-step';
import { TermsStep } from './onboarding/terms-step';
import { LaunchStep } from './onboarding/launch-step';
import { DAY_PRESETS, TIME_WINDOWS, scheduleWindows, type OnboardingDraft } from './onboarding/types';

const NEXT_SCREEN: Record<OnboardingStep, number> = {
  CATEGORY: 0,
  GOALS: 1,
  WEEK: 2,
  PERMISSIONS: 3,
  PAIRING: 4,
  FIRST_SESSION: 5,
};

const EASE = [0.22, 1, 0.36, 1] as const;

export function OnboardingWizard() {
  const t = useTranslations('onboarding');
  const me = useMeQuery();
  const goals = useGoalsQuery();
  const availability = useAvailabilityQuery();

  if (me.isLoading || goals.isLoading || availability.isLoading) {
    return <PageSkeleton label={t('loading')} />;
  }
  if (me.isError || !me.data || goals.isError || !goals.data || availability.isError) {
    return <p className="text-sm text-red-600 dark:text-red-400">{t('error')}</p>;
  }
  if (me.data.onboarding.completed) {
    return <CompletedCard />;
  }

  return (
    <OnboardingFlow
      name={me.data.displayName}
      category={me.data.userCategory}
      aims={me.data.focusAims}
      goals={goals.data}
      windows={availability.data ?? []}
      initialScreen={NEXT_SCREEN[me.data.onboarding.nextStep ?? 'CATEGORY']}
    />
  );
}

function CompletedCard() {
  const t = useTranslations('onboarding');
  const router = useRouter();
  return (
    <div className="mx-auto w-full max-w-xl">
      <Surface className="flex flex-col gap-4">
        <p className="text-sm text-muted-foreground">{t('completed')}</p>
        <PillButton className="w-fit" onClick={() => router.push(APP_ROUTES.DASHBOARD)}>
          {t('goToApp')}
        </PillButton>
      </Surface>
    </div>
  );
}

function OnboardingFlow({
  name,
  category,
  aims,
  goals,
  windows,
  initialScreen,
}: {
  name: string;
  category: UserCategory | null;
  aims: FocusAim[];
  goals: { daily: number | null; weekly: number | null; monthly: number | null };
  windows: Array<{ weekday: Weekday; startTime: string; endTime: string }>;
  initialScreen: number;
}) {
  const t = useTranslations('onboarding');
  const router = useRouter();
  const reduced = useReducedMotion();
  const step = useOnboardingStepMutation();
  const availability = useReplaceAvailabilityMutation();
  const devices = useDevicesQuery();

  const [index, setIndex] = useState(Math.min(Math.max(initialScreen, 0), 5));
  const [direction, setDirection] = useState(1);
  const [draft, setDraft] = useState<OnboardingDraft>(() => ({
    category,
    aims,
    ...initialGoals(goals),
    ...initialSchedule(windows),
    termsAccepted: false,
  }));

  const busy = step.isPending || availability.isPending;
  const failed = step.isError || availability.isError;

  const patch = (next: Partial<OnboardingDraft>) =>
    setDraft((current) => ({ ...current, ...next }));

  const goTo = (next: number) => {
    const bounded = Math.min(Math.max(next, 0), 5);
    if (bounded === index) return;
    setDirection(bounded > index ? 1 : -1);
    setIndex(bounded);
  };

  const advance = () => goTo(index + 1);

  const saveCategory = () => {
    if (!draft.category) return;
    step.mutate(
      { step: 'CATEGORY', data: { category: draft.category, aims: draft.aims } },
      { onSuccess: advance },
    );
  };

  const saveGoals = () => {
    step.mutate(
      {
        step: 'GOALS',
        data: {
          goals: {
            daily: draft.dailyMinutes,
            weekly: draft.weeklyMinutes,
            monthly: draft.monthlyMinutes,
          },
        },
      },
      { onSuccess: advance },
    );
  };

  const saveSchedule = () => {
    const windows = scheduleWindows(draft);
    if (windows.length === 0 || scheduleInvalid) return;
    availability.mutate(
      { windows },
      { onSuccess: () => step.mutate({ step: 'WEEK', data: {} }, { onSuccess: advance }) },
    );
  };

  const saveEcosystem = () => {
    step.mutate({ step: 'PERMISSIONS', data: {} }, { onSuccess: advance });
  };

  const saveTerms = () => {
    if (!draft.termsAccepted) return;
    step.mutate({ step: 'PAIRING', data: {} }, { onSuccess: advance });
  };

  const finish = (startTour: boolean) => {
    step.mutate(
      { step: 'FIRST_SESSION' },
      {
        onSuccess: () => {
          if (startTour) {
            localStorage.setItem(TOUR_PENDING_KEY, '1');
            resetSeenTours();
          } else {
            localStorage.removeItem(TOUR_PENDING_KEY);
          }
          router.push(APP_ROUTES.DASHBOARD);
          router.refresh();
        },
      },
    );
  };

  const onNext = () => {
    if (index === 0) return saveCategory();
    if (index === 1) return saveGoals();
    if (index === 2) return saveSchedule();
    if (index === 3) return saveEcosystem();
    if (index === 4) return saveTerms();
  };

  const scheduleWindowsDraft = scheduleWindows(draft);
  const scheduleInvalid =
    scheduleWindowsDraft.length === 0 ||
    scheduleWindowsDraft.some((window) => window.startTime === window.endTime) ||
    findAvailabilityOverlaps(scheduleWindowsDraft).length > 0;

  const goalsInvalid =
    draft.weeklyMinutes < GOAL_TARGET_MINUTE_BOUNDS.WEEKLY.min ||
    draft.weeklyMinutes > GOAL_TARGET_MINUTE_BOUNDS.WEEKLY.max ||
    draft.monthlyMinutes < GOAL_TARGET_MINUTE_BOUNDS.MONTHLY.min ||
    draft.monthlyMinutes > GOAL_TARGET_MINUTE_BOUNDS.MONTHLY.max;

  const nextDisabled =
    busy ||
    (index === 0 && !draft.category) ||
    (index === 1 && goalsInvalid) ||
    (index === 2 && scheduleInvalid) ||
    (index === 3 && !(devices.data ?? []).some((device) => device.revokedAt === null)) ||
    (index === 4 && !draft.termsAccepted);

  const variants = {
    enter: (move: number) => ({ opacity: 0, x: reduced ? 0 : move * 16 }),
    center: { opacity: 1, x: 0 },
    exit: (move: number) => ({ opacity: 0, x: reduced ? 0 : move * -16 }),
  };

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <OnboardingHeader index={index} onBack={() => goTo(index - 1)} />

      <Surface
        variant="glass"
        radius="panel"
        className="flex min-h-[30rem] flex-col p-5 sm:min-h-[32rem] sm:p-7"
      >
        <div className="flex-1">
          <AnimatePresence mode="wait" custom={direction} initial={false}>
            <motion.div
              key={index}
              custom={direction}
              variants={variants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.24, ease: EASE }}
            >
              {index === 0 ? (
                <WelcomeStep
                  name={name}
                  category={draft.category}
                  aims={draft.aims}
                  onCategory={(value) => patch({ category: value })}
                  onToggleAim={(aim) =>
                    patch({
                      aims: draft.aims.includes(aim)
                        ? draft.aims.filter((item) => item !== aim)
                        : [...draft.aims, aim],
                    })
                  }
                />
              ) : null}
              {index === 1 ? (
                <GoalsStep
                  dailyMinutes={draft.dailyMinutes}
                  weeklyMinutes={draft.weeklyMinutes}
                  monthlyMinutes={draft.monthlyMinutes}
                  customBreakdown={draft.customBreakdown}
                  onDailyChange={(minutes) =>
                    patch({
                      dailyMinutes: minutes,
                      ...(draft.customBreakdown
                        ? {}
                        : { weeklyMinutes: minutes * 7, monthlyMinutes: minutes * 30 }),
                    })
                  }
                  onWeeklyChange={(weeklyMinutes) => patch({ weeklyMinutes })}
                  onMonthlyChange={(monthlyMinutes) => patch({ monthlyMinutes })}
                  onToggleCustom={() =>
                    patch(
                      draft.customBreakdown
                        ? {
                            customBreakdown: false,
                            weeklyMinutes: draft.dailyMinutes * 7,
                            monthlyMinutes: draft.dailyMinutes * 30,
                          }
                        : { customBreakdown: true },
                    )
                  }
                />
              ) : null}
              {index === 2 ? (
                <ScheduleStep
                  draft={draft}
                  onDays={(days) => patch({ days })}
                  onWindows={(windows) => patch({ windows })}
                  onTime={(field, value) => patch({ [field]: value })}
                />
              ) : null}
              {index === 3 ? <EcosystemStep devices={devices.data ?? []} /> : null}
              {index === 4 ? (
                <TermsStep
                  accepted={draft.termsAccepted}
                  onAccepted={(termsAccepted) => patch({ termsAccepted })}
                />
              ) : null}
              {index === 5 ? (
                <LaunchStep
                  name={name}
                  dailyMinutes={draft.dailyMinutes}
                  days={draft.days}
                  windows={draft.windows}
                  startTime={draft.startTime}
                  endTime={draft.endTime}
                />
              ) : null}
            </motion.div>
          </AnimatePresence>
        </div>

        {failed ? (
          <p role="alert" className="mt-4 text-sm text-red-600 dark:text-red-400">
            {t('saveError')}
          </p>
        ) : null}

        <footer className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-black/10 pt-5 dark:border-white/10">
          <PillButton
            variant="ghost"
            size="sm"
            className={index === 0 ? 'invisible' : undefined}
            disabled={busy}
            onClick={() => goTo(index - 1)}
          >
            {t('back')}
          </PillButton>

          <div className="flex flex-wrap items-center justify-end gap-2">
            {index === 3 ? (
              <PillButton variant="ghost" size="sm" disabled={busy} onClick={saveEcosystem}>
                {t('skipForNow')}
              </PillButton>
            ) : null}

            {index < 5 ? (
              <PillButton
                disabled={nextDisabled}
                aria-busy={busy}
                onClick={onNext}
                className="min-w-32"
              >
                {busy ? t('saving') : index === 4 ? t('completeSetup') : t('continue')}
              </PillButton>
            ) : (
              <div className="flex flex-wrap items-center justify-end gap-2">
                <PillButton variant="outline" disabled={busy} onClick={() => finish(false)}>
                  {t('jumpToHome')}
                </PillButton>
                <PillButton disabled={busy} onClick={() => finish(true)}>
                  {t('startTour')}
                </PillButton>
              </div>
            )}
          </div>
        </footer>
      </Surface>
    </div>
  );
}

function initialGoals(goals: {
  daily: number | null;
  weekly: number | null;
  monthly: number | null;
}): Pick<OnboardingDraft, 'dailyMinutes' | 'weeklyMinutes' | 'monthlyMinutes' | 'customBreakdown'> {
  const daily = goals.daily ?? 90;
  return {
    dailyMinutes: daily,
    weeklyMinutes: goals.weekly ?? daily * 7,
    monthlyMinutes: goals.monthly ?? daily * 30,
    customBreakdown: false,
  };
}

function initialSchedule(
  windows: Array<{ weekday: Weekday; startTime: string; endTime: string }>,
): Pick<OnboardingDraft, 'days' | 'windows' | 'startTime' | 'endTime'> {
  const days = [...new Set(windows.map((window) => window.weekday))];
  const first = windows[0];
  if (!first) {
    return {
      days: [...DAY_PRESETS.WEEKDAYS],
      windows: ['MORNING'],
      ...TIME_WINDOWS.MORNING,
    };
  }
  const isPreset = (
    key: keyof typeof TIME_WINDOWS,
    window: { startTime: string; endTime: string },
  ) => TIME_WINDOWS[key].startTime === window.startTime && TIME_WINDOWS[key].endTime === window.endTime;
  const presets = (
    Object.keys(TIME_WINDOWS) as Array<keyof typeof TIME_WINDOWS>
  ).filter((key) => windows.some((window) => isPreset(key, window)));
  const custom = windows.find(
    (window) => !(Object.keys(TIME_WINDOWS) as Array<keyof typeof TIME_WINDOWS>).some((key) => isPreset(key, window)),
  );
  return {
    days: days.length > 0 ? days : [...DAY_PRESETS.WEEKDAYS],
    windows: custom ? [...presets, 'CUSTOM'] : presets.length > 0 ? presets : ['MORNING'],
    startTime: custom?.startTime ?? first.startTime,
    endTime: custom?.endTime ?? first.endTime,
  };
}
