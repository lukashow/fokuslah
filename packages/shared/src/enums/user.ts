export const USER_ROLES = ['USER', 'ADMIN'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const USER_STATUSES = ['PENDING_VERIFICATION', 'ACTIVE', 'PENDING_DELETION'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const USER_CATEGORIES = ['STUDENT', 'PROFESSIONAL', 'WORKER', 'OTHER'] as const;
export type UserCategory = (typeof USER_CATEGORIES)[number];

/**
 * Step 1 of onboarding: what the user wants to get out of Fokuslah!. Persisted
 * on the user profile; the set is stable because it only feeds copy and
 * personalisation, never enforcement.
 */
export const FOCUS_AIMS = [
  'EXAM_PREP',
  'DEEP_WORK',
  'HABIT_BUILDING',
  'PROJECT_DELIVERY',
  'BEAT_PROCRASTINATION',
] as const;
export type FocusAim = (typeof FOCUS_AIMS)[number];

export const LOCALES = ['en', 'ms', 'zh-CN'] as const;
export type Locale = (typeof LOCALES)[number];

export const WEEKDAYS = [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
  'SUNDAY',
] as const;
export type Weekday = (typeof WEEKDAYS)[number];

export const THEMES = ['LIGHT', 'DARK', 'SYSTEM'] as const;
export type Theme = (typeof THEMES)[number];

export const GOAL_PERIODS = ['DAILY', 'WEEKLY', 'MONTHLY'] as const;
export type GoalPeriod = (typeof GOAL_PERIODS)[number];

export const ONBOARDING_STEPS = [
  'CATEGORY',
  'GOALS',
  'WEEK',
  'PERMISSIONS',
  'BLOCKING',
  'PAIRING',
  'FIRST_SESSION',
] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

export const CONSENT_TYPES = [
  'CAMERA_MONITORING',
  'SCREEN_MONITORING',
  'BROWSER_ENRICHMENT',
] as const;
export type ConsentType = (typeof CONSENT_TYPES)[number];

export const AUTH_CLIENT_TYPES = ['WEB', 'EXTENSION', 'ANDROID', 'CAMERA_COMPANION'] as const;
export type AuthClientType = (typeof AUTH_CLIENT_TYPES)[number];

export const USER_ACTION_TOKEN_PURPOSES = ['EMAIL_VERIFICATION', 'PASSWORD_RESET'] as const;
export type UserActionTokenPurpose = (typeof USER_ACTION_TOKEN_PURPOSES)[number];

export const DATA_EXPORT_STATUSES = ['QUEUED', 'READY', 'EXPIRED', 'FAILED'] as const;
export type DataExportStatus = (typeof DATA_EXPORT_STATUSES)[number];
