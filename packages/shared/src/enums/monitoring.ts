export const DEVICE_TYPES = ['BROWSER_EXTENSION', 'ANDROID'] as const;
export const DEVICE_PLATFORMS = ['CHROME', 'FIREFOX', 'ANDROID'] as const;
export const DEVICE_CAPABILITIES = [
  'WEB_BLOCKING',
  'APP_BLOCKING',
  'NOTIFICATION_SUPPRESSION',
] as const;
export const WEB_STRATEGIES = ['BLOCKLIST', 'ALLOWLIST'] as const;
export const ANDROID_NOTIFICATION_SUPPRESSION_MODES = ['BLOCKED_APPS', 'ALL_NON_EXEMPT'] as const;
export type AndroidNotificationSuppressionMode =
  (typeof ANDROID_NOTIFICATION_SUPPRESSION_MODES)[number];
export const ENFORCEMENT_OVERRIDE_KINDS = ['TEMPORARY_UNLOCK', 'EMERGENCY_UNLOCK'] as const;
export const SCREEN_REASON_CODES = [
  'MATCHES_ACTIVITY',
  'DISTRACTION_TARGET_VISIBLE',
  'ENTERTAINMENT_CONTENT',
  'SOCIAL_FEED',
  'UNRELATED_DOCUMENT',
  'BLANK_OR_LOCKED',
  'AMBIGUOUS',
] as const;
export const PRESET_KINDS = [
  'DISTRACTION_SITES',
  'ALLOWLIST_SITES',
  'DISTRACTING_APPS',
  'ANDROID_ALLOWED_APPS',
  'ANDROID_SYSTEM_CRITICAL',
] as const;
export type PresetKind = (typeof PRESET_KINDS)[number];
export const ANDROID_PRESET_KINDS = [PRESET_KINDS[3], PRESET_KINDS[4]] as const;
export function isAndroidPresetKind(kind: PresetKind): boolean {
  return ANDROID_PRESET_KINDS.some((candidate) => candidate === kind);
}
export const STORED_OBJECT_PURPOSES = [
  'LARGE_TASK_DOCUMENT',
  'EXTRACTED_TEXT',
  'DATA_EXPORT',
  'PROFILE_AVATAR',
] as const;
export const AI_FEATURES = ['SCREEN_CHECK', 'LARGE_TASK_ANALYSIS'] as const;

/** Camera companion (BR-MON-20…23, BR-PAIR-06). */
export const HAND_ACTIVITY_STATES = [
  'WORKING',
  'IDLE',
  'NO_HANDS',
  'PHONE',
  'UNCALIBRATED',
] as const;
export type HandActivityState = (typeof HAND_ACTIVITY_STATES)[number];
export const HAND_CHECK_RESULTS = ['PENDING', 'PASS', 'NO_HANDS', 'NOISY'] as const;
export type HandCheckResult = (typeof HAND_CHECK_RESULTS)[number];
export const HAND_CALIBRATION_QUALITIES = ['GOOD', 'WEAK'] as const;
export type HandCalibrationQuality = (typeof HAND_CALIBRATION_QUALITIES)[number];
export const COMPANION_OFFER_CLOSE_REASONS = [
  'ACCEPTED',
  'CANCELLED',
  'EXPIRED',
  'SUPERSEDED',
] as const;
export type CompanionOfferCloseReason = (typeof COMPANION_OFFER_CLOSE_REASONS)[number];
