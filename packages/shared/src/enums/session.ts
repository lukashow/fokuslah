export const SESSION_CATEGORIES = ['STUDY', 'WORK', 'PERSONAL_PROJECT'] as const;
export type SessionCategory = (typeof SESSION_CATEGORIES)[number];

export const SESSION_STATUSES = ['ACTIVE', 'COMPLETED', 'ABORTED'] as const;
export type SessionStatus = (typeof SESSION_STATUSES)[number];

export const SESSION_PHASES = ['FOCUS', 'SHORT_BREAK', 'LONG_BREAK'] as const;
export type SessionPhase = (typeof SESSION_PHASES)[number];

export const RUN_STATES = ['RUNNING', 'PAUSED', 'AUTO_PAUSED'] as const;
export type RunState = (typeof RUN_STATES)[number];

export const PAUSE_REASONS = [
  'USER',
  'PHASE_BOUNDARY',
  'HOST_LOST',
  'EXTENSION_DISCONNECTED',
] as const;
export type PauseReason = (typeof PAUSE_REASONS)[number];

export const SESSION_END_REASONS = [
  'USER_STOPPED',
  'PLANNED_CYCLES_DONE',
  'ABANDONED',
  'ACCOUNT_DELETED',
] as const;
export type SessionEndReason = (typeof SESSION_END_REASONS)[number];

export const FOCUS_SESSION_EVENT_TYPES = [
  'STARTED',
  'PAUSED',
  'RESUMED',
  'AUTO_PAUSED',
  'AUTO_RESUMED',
  'PHASE_STARTED',
  'PHASE_EXTENDED',
  'BREAK_SKIPPED',
  'HOST_CHANGED',
  'TASKS_CHANGED',
  'CURRENT_TASK_CHANGED',
  'ENDED',
] as const;
export type FocusSessionEventType = (typeof FOCUS_SESSION_EVENT_TYPES)[number];

export const TIMER_PRESETS = ['CLASSIC', 'EXTENDED'] as const;
export type TimerPreset = (typeof TIMER_PRESETS)[number];

export const MONITORING_COMPONENTS = ['FACE', 'GAZE', 'HAND', 'SCREEN', 'MOBILE_PRESENCE'] as const;
export type MonitoringComponent = (typeof MONITORING_COMPONENTS)[number];

export const HAND_SOURCES = ['WEBCAM', 'PHONE_CAMERA'] as const;
export type HandSource = (typeof HAND_SOURCES)[number];

export const ALERT_TYPES = ['SOUND', 'OVERLAY'] as const;
export type AlertType = (typeof ALERT_TYPES)[number];

export const DISTRACTION_KINDS = ['VIOLATION', 'INTERCEPT'] as const;
export type DistractionKind = (typeof DISTRACTION_KINDS)[number];

export const DISTRACTION_SOURCES = [
  'FACE_ABSENT',
  'HEAD_OUT_OF_RANGE',
  'GAZE_OUT_OF_RANGE',
  'HAND_IDLE',
  'PHONE_IN_HAND',
  'SCREEN_IRRELEVANT',
  'DISTRACTING_SITE',
  'MOBILE_DISCONNECTED',
  'BLOCKED_SITE',
  'BLOCKED_APP',
] as const;
export type DistractionSource = (typeof DISTRACTION_SOURCES)[number];

export const VIOLATION_END_REASONS = [
  'RECOVERED',
  'ACKNOWLEDGED',
  'SESSION_PAUSED',
  'PHASE_ENDED',
  'SESSION_ENDED',
] as const;
export type ViolationEndReason = (typeof VIOLATION_END_REASONS)[number];

export const DISTRACTION_CATEGORIES = [
  'SOCIAL_MEDIA',
  'VIDEO_STREAMING',
  'GAMING',
  'MESSAGING',
  'NEWS',
  'SHOPPING',
  'ENTERTAINMENT',
  'ADULT',
  'OTHER',
] as const;
export type DistractionCategory = (typeof DISTRACTION_CATEGORIES)[number];

export const PLATFORMS = ['WEB', 'ANDROID'] as const;
export type Platform = (typeof PLATFORMS)[number];

export const SCREEN_RELEVANCES = ['RELEVANT', 'IRRELEVANT', 'UNCERTAIN'] as const;
export type ScreenRelevance = (typeof SCREEN_RELEVANCES)[number];

export const PAIRING_PURPOSES = [
  'CAMERA_COMPANION',
  'ANDROID_PAIRING',
  'ANDROID_LOCKDOWN',
] as const;
export type PairingPurpose = (typeof PAIRING_PURPOSES)[number];

export const DISTRACTION_TARGET_TYPES = ['DOMAIN', 'APP_NAME'] as const;
export type DistractionTargetType = (typeof DISTRACTION_TARGET_TYPES)[number];
