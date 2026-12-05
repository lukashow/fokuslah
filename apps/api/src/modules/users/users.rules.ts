import { ONBOARDING_STEPS, type GoalPeriod, type OnboardingStep } from '@fokuslah/shared';

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * FR-USR-03: a deep-partial PATCH merges into the stored document. Objects merge
 * recursively, arrays and scalars replace, `undefined` never clears a value.
 */
export function mergePreferences<T>(base: T, patch: unknown): T {
  if (!isPlainObject(patch)) return (patch === undefined ? base : patch) as T;
  const result: Record<string, unknown> = isPlainObject(base) ? { ...base } : {};
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue;
    result[key] = isPlainObject(value) ? mergePreferences(result[key], value) : value;
  }
  return result as T;
}

/** Local calendar date in the user's timezone (BR-GEN-03), `YYYY-MM-DD`. */
export function localDateIn(timeZone: string, now: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/**
 * user-lifecycle §2: optional steps are skippable, so the next step is the first
 * required one that is incomplete — category, then the daily goal, then the
 * final "start your first session" step.
 */
export function nextStepOf(
  user: {
    userCategory: string | null;
    onboardingCompletedAt: Date | null;
    onboardingStep?: string | null;
  },
  periods: readonly GoalPeriod[],
): OnboardingStep | null {
  if (user.onboardingCompletedAt) return null;
  // The redesigned six-step flow stores its furthest step so a reload resumes
  // where the user left off (AC-USR-05), including the optional steps.
  const stored = user.onboardingStep;
  if (stored && (ONBOARDING_STEPS as readonly string[]).includes(stored)) {
    return stored as OnboardingStep;
  }
  if (!user.userCategory) return 'CATEGORY';
  if (!periods.includes('DAILY')) return 'GOALS';
  const last = ONBOARDING_STEPS[ONBOARDING_STEPS.length - 1];
  return last ?? 'FIRST_SESSION';
}
