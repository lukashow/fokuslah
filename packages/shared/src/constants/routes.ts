/**
 * Web route constants (naming.md §6). Static routes are strings; routes with
 * dynamic segments are functions so callers never build paths by hand.
 */
export const APP_ROUTES = {
  HOME: '/',
  LOGIN: '/login',
  REGISTER: '/register',
  FORGOT_PASSWORD: '/forgot-password',
  RESET_PASSWORD: '/reset-password',
  VERIFY_EMAIL: '/verify-email',
  EMAIL_ACTION: '/auth/action',
  VERIFY_EMAIL_PENDING: '/verify-email/pending',
  ONBOARDING: '/onboarding',

  DASHBOARD: '/dashboard',
  FOCUS: '/focus',
  FOCUS_PREPARE: '/focus/prepare',
  FOCUS_CALIBRATE: '/focus/calibrate',
  FOCUS_SESSION: (sessionId: string) => `/focus/session/${sessionId}`,
  FOCUS_SESSION_SUMMARY: (sessionId: string) => `/focus/session/${sessionId}/summary`,
  CAMERA_COMPANION: '/companion/camera',
  HISTORY: '/history',

  TASKS: '/tasks',
  HABITS: '/habits',
  CALENDAR: '/calendar',
  CALENDAR_SETUP: '/calendar/setup',
  ANALYTICS: '/analytics',
  NOTIFICATIONS: '/notifications',

  SETTINGS: '/settings',
  SETTINGS_PROFILE: '/settings/profile',
  SETTINGS_ACCOUNT: '/settings/account',
  SETTINGS_PREFERENCES: '/settings/preferences',
  SETTINGS_GOALS: '/settings/goals',
  SETTINGS_NOTIFICATIONS: '/settings/notifications',
  SETTINGS_FOCUS: '/settings/focus',
  SETTINGS_PLANNING: '/settings/planning',
  SETTINGS_MONITORING: '/settings/monitoring',
  SETTINGS_CALIBRATION: '/settings/calibration',
  SETTINGS_HYDRATION: '/settings/hydration',
  SETTINGS_AMBIENCE: '/settings/ambience',
  SETTINGS_PRIVACY: '/settings/privacy',
  SETTINGS_DISTRACTIONS: '/settings/distractions',
  ADMIN_PRESETS: '/admin/presets',
  ADMIN_MEDIA: '/admin/media',
  SETTINGS_SECURITY: '/settings/security',

  // P2 (behind FEATURE_ENFORCEMENT)
  SETTINGS_DEVICES: '/settings/devices',
  SETTINGS_BLOCKING: '/settings/blocking',
  DEVICES_PAIR: '/devices/pair',

  // P3 (behind FEATURE_AI_PLANNING)
  PLANNER: '/planner',
  PLANNER_NEW: '/planner/new',
  LARGE_TASK: (largeTaskId: string) => `/planner/${largeTaskId}`,

  // P4 (behind FEATURE_SOCIAL)
  SETTINGS_SOCIAL: '/settings/social',
  ROOMS: '/rooms',
  ROOM: (roomId: string) => `/rooms/${roomId}`,
  LEADERBOARDS: '/leaderboards',
  ACHIEVEMENTS: '/achievements',

  ADMIN: '/admin',
} as const;
