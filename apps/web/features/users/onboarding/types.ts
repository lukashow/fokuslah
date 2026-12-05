import type { FocusAim, UserCategory, Weekday } from '@fokuslah/shared';

/** The six screens of the redesigned first-run flow. */
export const ONBOARDING_SCREEN_COUNT = 6;

export const TIME_WINDOWS = {
  EARLY: { startTime: '06:00', endTime: '09:00' },
  MORNING: { startTime: '09:00', endTime: '12:00' },
  AFTERNOON: { startTime: '12:00', endTime: '17:00' },
  EVENING: { startTime: '17:00', endTime: '21:00' },
  LATE: { startTime: '21:00', endTime: '23:59' },
} as const;

export type TimeWindowKey = keyof typeof TIME_WINDOWS | 'CUSTOM';

export interface OnboardingDraft {
  category: UserCategory | null;
  aims: FocusAim[];
  dailyMinutes: number;
  weeklyMinutes: number;
  monthlyMinutes: number;
  customBreakdown: boolean;
  days: Weekday[];
  /** One or more time windows; CUSTOM uses startTime/endTime. */
  windows: TimeWindowKey[];
  startTime: string;
  endTime: string;
  termsAccepted: boolean;
}

/** One availability row per selected day and time window. */
export function scheduleWindows(
  draft: Pick<OnboardingDraft, 'days' | 'windows' | 'startTime' | 'endTime'>,
) {
  return draft.days.flatMap((weekday) =>
    draft.windows.map((key) => {
      const times =
        key === 'CUSTOM'
          ? { startTime: draft.startTime, endTime: draft.endTime }
          : TIME_WINDOWS[key];
      return { weekday, ...times, isPreferred: true };
    }),
  );
}

/** Canonical day order used by every schedule control. */
export const DAYS: readonly Weekday[] = [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
  'SUNDAY',
];

export const DAY_PRESETS = {
  WEEKDAYS: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'] as Weekday[],
  WEEKENDS: ['SATURDAY', 'SUNDAY'] as Weekday[],
  EVERY_DAY: [...DAYS],
} as const;

export type DayPreset = keyof typeof DAY_PRESETS;

export const GOAL_RANKS = [
  { id: 'SPROUT', maxMinutes: 45 },
  { id: 'MAKER', maxMinutes: 105 },
  { id: 'ARCHITECT', maxMinutes: 210 },
  { id: 'GRANDMASTER', maxMinutes: Number.POSITIVE_INFINITY },
] as const;

export type GoalRank = (typeof GOAL_RANKS)[number]['id'];

export function rankForMinutes(minutes: number): GoalRank {
  return GOAL_RANKS.find((rank) => minutes <= rank.maxMinutes)?.id ?? 'GRANDMASTER';
}

/** Low-tier sage → high-tier peach, using only the existing palette tokens. */
export const RANK_TONES: Record<GoalRank, string> = {
  SPROUT: 'bg-sage text-ink',
  MAKER: 'bg-sky text-ink',
  ARCHITECT: 'bg-lavender text-ink',
  GRANDMASTER: 'bg-peach text-ink ring-1 ring-inset ring-ink/15',
};

/** A full focus day used as the comparison baseline for the strength line. */
export const FOCUS_DAY_BENCHMARK_MINUTES = 360;

/**
 * Percentage of a 6-hour focus day covered by the chosen daily target. This is
 * a local, honest comparison — it never claims a population percentile.
 */
export function goalStrengthPercent(minutes: number): number {
  const percent = ((minutes - 15) / (FOCUS_DAY_BENCHMARK_MINUTES - 15)) * 100;
  return Math.max(0, Math.min(100, Math.round(percent)));
}

/** Summarises the chosen days for the Mad-Libs sentence and the launch pill. */
export function describeDays(days: readonly Weekday[]): 'NONE' | DayPreset | 'CUSTOM' {
  const set = new Set(days);
  if (set.size === 0) return 'NONE';
  if (set.size === 7) return 'EVERY_DAY';
  if (set.size === 5 && DAY_PRESETS.WEEKDAYS.every((day) => set.has(day))) return 'WEEKDAYS';
  if (set.size === 2 && DAY_PRESETS.WEEKENDS.every((day) => set.has(day))) return 'WEEKENDS';
  return 'CUSTOM';
}

export function sameDays(a: readonly Weekday[], b: readonly Weekday[]): boolean {
  if (a.length !== b.length) return false;
  const set = new Set(a);
  return b.every((day) => set.has(day));
}

/** `90` → `1.5`; whole hours drop the decimal. */
export function hoursLabel(minutes: number): string {
  const hours = minutes / 60;
  return Number.isInteger(hours) ? String(hours) : hours.toFixed(1);
}
