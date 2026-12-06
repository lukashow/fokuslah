import {
  ALERT_TYPES,
  ANDROID_NOTIFICATION_SUPPRESSION_MODES,
  DEVICE_TYPES,
  DEVICE_PLATFORMS,
  DEVICE_CAPABILITIES,
  WEB_STRATEGIES,
  ENFORCEMENT_OVERRIDE_KINDS,
  SCREEN_REASON_CODES,
  PRESET_KINDS,
  STORED_OBJECT_PURPOSES,
  AI_FEATURES,
  AUTH_CLIENT_TYPES,
  COMPANION_OFFER_CLOSE_REASONS,
  DATA_EXPORT_STATUSES,
  DISTRACTION_CATEGORIES,
  DISTRACTION_KINDS,
  DISTRACTION_SOURCES,
  DISTRACTION_TARGET_TYPES,
  FIXED_BLOCK_CATEGORIES,
  FLEXIBLE_BLOCK_CATEGORIES,
  FLEXIBLE_PLACEMENT_SOURCES,
  FOCUS_SESSION_EVENT_TYPES,
  GOAL_PERIODS,
  HABIT_FREQUENCIES,
  HABIT_SCHEDULE_MODES,
  HAND_SOURCES,
  LOCALES,
  MEDIA_KINDS,
  MEDIA_SOURCES,
  MONITORING_COMPONENTS,
  NOTIFICATION_CHANNELS,
  NOTIFICATION_TYPES,
  PAUSE_REASONS,
  PAIRING_PURPOSES,
  PLATFORMS,
  RUN_STATES,
  SCREEN_RELEVANCES,
  SESSION_CATEGORIES,
  SESSION_END_REASONS,
  SESSION_PHASES,
  SESSION_STATUSES,
  TASK_BLOCK_SOURCES,
  TASK_BLOCK_STATUSES,
  TASK_PRIORITIES,
  TASK_SOURCES,
  TASK_STATUSES,
  THEMES,
  TIMER_PRESETS,
  USER_ACTION_TOKEN_PURPOSES,
  USER_CATEGORIES,
  USER_ROLES,
  USER_STATUSES,
  VIOLATION_END_REASONS,
  WEEKDAYS,
} from '@fokuslah/shared';
import { pgEnum } from 'drizzle-orm/pg-core';

export const deviceTypeEnum = pgEnum('device_type', DEVICE_TYPES);
export const devicePlatformEnum = pgEnum('device_platform', DEVICE_PLATFORMS);
export const deviceCapabilityEnum = pgEnum('device_capability', DEVICE_CAPABILITIES);
export const webStrategyEnum = pgEnum('web_strategy', WEB_STRATEGIES);
export const androidNotificationSuppressionModeEnum = pgEnum(
  'android_notification_suppression_mode',
  ANDROID_NOTIFICATION_SUPPRESSION_MODES,
);
export const enforcementOverrideKindEnum = pgEnum(
  'enforcement_override_kind',
  ENFORCEMENT_OVERRIDE_KINDS,
);
export const screenReasonCodeEnum = pgEnum('screen_reason_code', SCREEN_REASON_CODES);
export const presetKindEnum = pgEnum('preset_kind', PRESET_KINDS);
export const storedObjectPurposeEnum = pgEnum('stored_object_purpose', STORED_OBJECT_PURPOSES);
export const aiFeatureEnum = pgEnum('ai_feature', AI_FEATURES);

export const userRoleEnum = pgEnum('user_role', USER_ROLES);
export const userStatusEnum = pgEnum('user_status', USER_STATUSES);
export const userCategoryEnum = pgEnum('user_category', USER_CATEGORIES);
export const localeEnum = pgEnum('locale', LOCALES);
export const weekdayEnum = pgEnum('weekday', WEEKDAYS);
export const themeEnum = pgEnum('theme', THEMES);
export const goalPeriodEnum = pgEnum('goal_period', GOAL_PERIODS);
export const authClientTypeEnum = pgEnum('auth_client_type', AUTH_CLIENT_TYPES);
export const userActionTokenPurposeEnum = pgEnum(
  'user_action_token_purpose',
  USER_ACTION_TOKEN_PURPOSES,
);
export const dataExportStatusEnum = pgEnum('data_export_status', DATA_EXPORT_STATUSES);

export const sessionCategoryEnum = pgEnum('session_category', SESSION_CATEGORIES);
export const sessionStatusEnum = pgEnum('session_status', SESSION_STATUSES);
export const sessionPhaseEnum = pgEnum('session_phase', SESSION_PHASES);
export const runStateEnum = pgEnum('run_state', RUN_STATES);
export const pauseReasonEnum = pgEnum('pause_reason', PAUSE_REASONS);
export const sessionEndReasonEnum = pgEnum('session_end_reason', SESSION_END_REASONS);
export const focusSessionEventTypeEnum = pgEnum(
  'focus_session_event_type',
  FOCUS_SESSION_EVENT_TYPES,
);
export const timerPresetEnum = pgEnum('timer_preset', TIMER_PRESETS);
export const monitoringComponentEnum = pgEnum('monitoring_component', MONITORING_COMPONENTS);
export const handSourceEnum = pgEnum('hand_source', HAND_SOURCES);
export const alertTypeEnum = pgEnum('alert_type', ALERT_TYPES);
export const distractionKindEnum = pgEnum('distraction_kind', DISTRACTION_KINDS);
export const distractionSourceEnum = pgEnum('distraction_source', DISTRACTION_SOURCES);
export const violationEndReasonEnum = pgEnum('violation_end_reason', VIOLATION_END_REASONS);
export const distractionCategoryEnum = pgEnum('distraction_category', DISTRACTION_CATEGORIES);
export const platformEnum = pgEnum('platform', PLATFORMS);
export const screenRelevanceEnum = pgEnum('screen_relevance', SCREEN_RELEVANCES);
export const pairingPurposeEnum = pgEnum('pairing_purpose', PAIRING_PURPOSES);
export const distractionTargetTypeEnum = pgEnum(
  'distraction_target_type',
  DISTRACTION_TARGET_TYPES,
);

export const taskStatusEnum = pgEnum('task_status', TASK_STATUSES);
export const taskPriorityEnum = pgEnum('task_priority', TASK_PRIORITIES);
export const taskSourceEnum = pgEnum('task_source', TASK_SOURCES);
export const habitFrequencyEnum = pgEnum('habit_frequency', HABIT_FREQUENCIES);
export const habitScheduleModeEnum = pgEnum('habit_schedule_mode', HABIT_SCHEDULE_MODES);
export const mediaKindEnum = pgEnum('media_kind', MEDIA_KINDS);
export const mediaSourceEnum = pgEnum('media_source', MEDIA_SOURCES);

export const fixedBlockCategoryEnum = pgEnum('fixed_block_category', FIXED_BLOCK_CATEGORIES);
export const flexibleBlockCategoryEnum = pgEnum(
  'flexible_block_category',
  FLEXIBLE_BLOCK_CATEGORIES,
);
export const taskBlockStatusEnum = pgEnum('task_block_status', TASK_BLOCK_STATUSES);
export const taskBlockSourceEnum = pgEnum('task_block_source', TASK_BLOCK_SOURCES);
export const flexiblePlacementSourceEnum = pgEnum(
  'flexible_placement_source',
  FLEXIBLE_PLACEMENT_SOURCES,
);

export const notificationTypeEnum = pgEnum('notification_type', NOTIFICATION_TYPES);
export const notificationChannelEnum = pgEnum('notification_channel', NOTIFICATION_CHANNELS);
export const companionOfferCloseReasonEnum = pgEnum(
  'companion_offer_close_reason',
  COMPANION_OFFER_CLOSE_REASONS,
);
