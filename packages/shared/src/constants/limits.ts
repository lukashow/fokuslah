import { WEEKDAYS } from '../enums';

/**
 * Tunable business constants (feature-rules §13). Every value is defined here
 * once; changing a value requires updating the table in `feature-rules.md`.
 */

export const SESSION_HEARTBEAT_SECONDS = 15;
export const DISTRACTION_TARGET_MAX = 200;
export const DISTRACTION_APP_NAME_MAX = 60;
export const PRESET_ITEMS_MAX = 500;

/** Inclusive local-period goal target bounds (domain-model §2.3). */
export const GOAL_TARGET_MINUTE_BOUNDS = {
  DAILY: { min: 15, max: 960 },
  WEEKLY: { min: 60, max: 6720 },
  MONTHLY: { min: 60, max: 28800 },
} as const;
export const SESSION_HOST_LOST_SECONDS = 120;
export const SESSION_ABANDON_HOURS = 6;
export const SESSION_MAX_HOURS = 12;
export const SESSION_ABORT_RATIO = 0.5;
export const SESSION_EXTEND_OPTIONS_MINUTES = [5, 10, 15] as const;
export const SESSION_MAX_EXTENSION_MINUTES = 60;
export const SESSION_COUNTDOWN_SECONDS = 10;
export const ADVANCE_TOLERANCE_SECONDS = 300;

export const VIOLATION_GRACE_DEFAULT = 30;
export const VIOLATION_GRACE_MIN = 5;
export const VIOLATION_GRACE_MAX = 60;
export const FACE_ABSENCE_WINDOW_MS = 2000;
export const FACE_ABSENCE_MIN_SHARE = 0.7;
export const HEAD_MARGIN_DEGREES = 5;
export const GAZE_MARGIN_RATIO = 0.1;
export const MONITORING_MIN_FPS = 1;
export const MONITORING_LOW_FPS_SECONDS = 10;
export const HAND_ABSENT_ALERT_SECONDS = 15;
export const COMPANION_DISCONNECT_SECONDS = 15;
export const MOBILE_PRESENCE_TIMEOUT_SECONDS = 60;

export const HAND_IDLE_DEFAULT = 120;
export const HAND_IDLE_MIN = 30;
export const HAND_IDLE_MAX = 600;

/** On-device hand activity and phone-in-hand thresholds (CR-0012, feature-rules §13). */
export const HAND_THRESHOLD_FACTOR = 0.35;
export const HAND_THRESHOLD_FLOOR = 1.05;
export const HAND_HYSTERESIS = 0.15;
export const HAND_MIN_DWELL_SECONDS = 0.5;
export const HAND_ABSENT_GRACE_SECONDS = 0.3;
export const HAND_MAX_TRACK_SPEED = 25;
export const HAND_SMOOTHING = 0.75;
export const HAND_FILTER_MIN_CUTOFF = 1.0;
export const HAND_FILTER_BETA = 4.0;
export const HAND_FILTER_D_CUTOFF = 1.0;
export const HAND_NUM_HANDS = 2;
export const HAND_MIN_DETECTION_CONFIDENCE = 0.6;
export const HAND_MIN_PRESENCE_CONFIDENCE = 0.5;
export const HAND_MIN_TRACKING_CONFIDENCE = 0.5;
export const HAND_CALIBRATION_PHASE_SECONDS = 6;
export const HAND_CALIBRATION_SETTLE_SECONDS = 1.5;
export const HAND_CALIBRATION_MIN_SAMPLES = 20;
export const HAND_CALIBRATION_MIN_SEPARATION = 1.5;
export const HAND_CALIBRATION_GOOD_SEPARATION = 2.5;
export const HAND_CALIBRATION_MIN_GAP = 0.02;
export const HAND_CALIBRATION_LOW_FPS = 20;
export const HAND_SESSION_CHECK_SECONDS = 15;
export const HAND_SESSION_CHECK_MAX_ABSENT_SHARE = 0.2;
export const HAND_SESSION_CHECK_NOISE_PERCENTILE = 0.1;
export const HAND_SESSION_CHECK_MAX_NOISE_RATIO = 2;
export const PHONE_SCORE_PREFILTER = 0.15;
export const PHONE_MIN_SCORE = 0.3;
export const PHONE_HELD_MIN_OVERLAP = 0.12;
export const PHONE_HELD_PALM_PAD = 0.25;
export const PHONE_CONFIRM_SECONDS = 0.4;
export const PHONE_RELEASE_SECONDS = 1.5;
export const PHONE_DETECT_INTERVAL_MS = 500;
export const COMPANION_HEARTBEAT_SECONDS = 5;
export const MONITORING_ENGINE_VERSION = 1;

export const RECOVERY_STABLE_SECONDS = 2;
/** The reminder keeps chiming every 10 s until it is acknowledged or the condition clears. */
export const ALERT_REPEAT_SECONDS = 10;

/** Historical session snapshots only; new sessions use an eligible-time heartbeat. */
export const SCREEN_CHECK_INTERVAL_DEFAULT = 30;
export const SCREEN_HEARTBEAT_SECONDS = 30;
export const SCREEN_HEARTBEAT_MAX_SECONDS = 60;
export const SCREEN_CONFIRM_DELAY_SECONDS = 5;
export const SCREEN_MIN_DISPATCH_GAP_SECONDS = 5;
export const SCREEN_CHECK_INTERVAL_MIN = 15;
export const SCREEN_CHECK_INTERVAL_MAX = 120;
export const SCREEN_IRRELEVANT_MIN_CONFIDENCE = 0.7;
/** A single strongly irrelevant result confirms immediately. */
export const SCREEN_IRRELEVANT_STRONG_CONFIDENCE = 0.8;
export const SCREEN_IRRELEVANT_CONSECUTIVE = 2;
export const SCREEN_DEGRADED_FAILURES = 3;
export const SCREEN_MAX_EDGE_PX = 960;
/** Temporary ingress ceiling for installed clients that predate the 960 px encoder. */
export const SCREEN_LEGACY_API_MAX_EDGE_PX = 1024;
export const SCREEN_JPEG_QUALITY = 0.6;
export const SCREEN_MAX_BYTES = 409600;
export const SCREEN_PROMPT_TEXT_TOKEN_BUDGET = 2000;
export const SCREEN_PROMPT_TOPICS_MAX = 10;
export const AI_SCREEN_TIMEOUT_MS = 15000;

export const CALIBRATION_STALE_DAYS = 14;
export const PAIRING_CODE_TTL_SECONDS = 120;
export const PAIRING_CODE_LENGTH = 8;
export const PAIRING_CODE_MAX_OPEN = 5;
export const PAIRING_CODE_CLAIM_IP_PER_MINUTE = 10;
export const DEVICE_ACTIVE_MAX = 10;
export const DEVICE_NAME_MAX = 60;
export const FCM_TOKEN_MAX = 4096;
export const DEVICE_PRESENCE_INTERVAL_SECONDS = 300;
/** Camera companion (BR-PAIR-03, BR-PAIR-06, realtime.md §4). */
export const COMPANION_OFFER_TTL_SECONDS = 120;
export const COMPANION_BIND_WINDOW_MINUTES = 10;
export const COMPANION_MAX_HOURS = 12;
export const COMPANION_CALIBRATION_MIN_INTERVAL_SECONDS = 5;
/** Authenticated sockets get doubled inbound event budgets (CR-0021). */
export const REALTIME_RATE_AUTHENTICATED_MULTIPLIER = 2;

export const TEMP_UNLOCK_MAX_MINUTES = 15;
export const WEB_ALLOWLIST_MAX = 200;
export const ANDROID_APP_RULE_MAX = 300;
export const CLIENT_EVENT_FUTURE_SKEW_MS = 5000;
export const ENFORCEMENT_ACK_MAX_PER_SECOND = 5;
export const EMERGENCY_UNLOCK_MINUTES = 5;
export const EMERGENCY_UNLOCK_DAILY_MAX = 3;
export const ENFORCEMENT_FOCUS_VALIDITY_MINUTES = 15;
export const ENFORCEMENT_REFRESH_MINUTES = 5;
export const ENFORCEMENT_ACK_TIMEOUT_SECONDS = 10;
export const INTERCEPT_DEDUPE_SECONDS = 60;

export const AI_QUOTA_SCREEN_CHECK = 600;
export const AI_QUOTA_LARGE_TASK_ANALYSIS = 20;

export const SESSION_MAX_TASKS = 5;
export const SESSION_ABORT_REASON_MAX = 280;

/** Timer configuration limits from BR-SES-17 (validation bounds, not §13 tunables). */
export const SESSION_TIMER_BOUNDS = {
  focusMinutes: { min: 5, max: 180 },
  shortBreakMinutes: { min: 1, max: 30 },
  longBreakMinutes: { min: 5, max: 60 },
  cyclesBeforeLongBreak: { min: 2, max: 8 },
  plannedCycles: { min: 1, max: 12 },
} as const;

/** BR-SES-17 presets: CLASSIC 25/5/15 every 4; EXTENDED 50/10/30 every 2. */
export const TIMER_PRESET_CONFIG = {
  CLASSIC: {
    focusMinutes: 25,
    shortBreakMinutes: 5,
    longBreakMinutes: 15,
    cyclesBeforeLongBreak: 4,
  },
  EXTENDED: {
    focusMinutes: 50,
    shortBreakMinutes: 10,
    longBreakMinutes: 30,
    cyclesBeforeLongBreak: 2,
  },
} as const;

export const DEFAULT_AVAILABILITY = {
  weekdays: WEEKDAYS,
  startTime: '08:00',
  endTime: '22:00',
  isPreferred: false,
} as const;

export const CALENDAR_MAX_RANGE_DAYS = 62;
export const AVAILABILITY_WINDOW_MAX = 50;
export const FIXED_BLOCK_MAX = 100;

/** Fixed-commitment document extraction (calendar setup). */
export const FIXED_COMMITMENT_UPLOAD_MAX_FILES = 3;
export const FIXED_COMMITMENT_UPLOAD_MAX_BYTES = 1_048_576;
export const FIXED_COMMITMENT_EXTRACTION_DAILY_LIMIT = 3;
export const FIXED_COMMITMENT_EXTRACTION_MAX_ITEMS = 50;
export const FIXED_COMMITMENT_UPLOAD_TYPES = ['application/pdf', 'image/jpeg', 'image/png'] as const;
export const FLEXIBLE_BLOCK_MAX = 20;
export const FLEXIBLE_DURATION_MIN_MINUTES = 15;
export const FLEXIBLE_DURATION_MAX_MINUTES = 480;
export const FLEXIBLE_TIMES_PER_WEEK_MAX = 14;
/** FR-TLS-05: maximum non-done tasks per user. */
export const TASK_ACTIVE_MAX = 2000;

export const TASK_BLOCK_MIN_MINUTES = 15;
export const TASK_BLOCK_MAX_MINUTES = 240;
export const AUTO_BLOCK_MIN_MINUTES = 25;
export const TASK_BLOCK_MISSED_AFTER_MINUTES = 60;
export const SCHEDULING_STEP_MINUTES = 15;
export const SCHEDULING_DEBOUNCE_SECONDS = 60;
export const REBALANCE_FREEZE_MINUTES = 60;

export const PLAN_MAX_DAILY_MINUTES_DEFAULT = 360;
export const PLAN_MAX_DAILY_MINUTES_MIN = 60;
export const PLAN_MAX_DAILY_MINUTES_MAX = 720;
export const PLAN_PREFERRED_BLOCK_MINUTES_DEFAULT = 50;
export const PLAN_PREFERRED_BLOCK_MINUTES_MIN = 25;
export const PLAN_PREFERRED_BLOCK_MINUTES_MAX = 120;
export const PLAN_MIN_GAP_MINUTES_DEFAULT = 10;
export const PLAN_BUFFER_RATIO = 0.1;
export const PLAN_BUFFER_MAX_DAYS = 3;
export const PLAN_BUFFER_MIN_SPAN_DAYS = 3;
export const DEADLINE_SUGGESTION_FACTOR = 1.25;
export const DEADLINE_SUGGESTION_MAX_DAYS = 180;
export const DEADLINE_EXTRACTION_MIN_CONFIDENCE = 0.6;
export const LARGE_TASK_ITEMS_MIN = 3;
export const LARGE_TASK_ITEMS_MAX = 40;

export const FLEXIBLE_DEFAULT_WINDOW = {
  windowStart: '08:00',
  windowEnd: '23:00',
} as const;

export const HABIT_ACTIVE_MAX = 30;
export const HABIT_STREAK_WINDOW_DAYS = 35;
export const HABIT_DAILY_TARGET_MIN = 1;
export const HABIT_DAILY_TARGET_MAX = 30;
export const HABIT_REMINDER_TIMES_MAX = 3;
export const HABIT_INTERVAL_MINUTES_MIN = 15;
export const HABIT_INTERVAL_MINUTES_MAX = 180;
export const HABIT_INTERVAL_MINUTES_DEFAULT = 30;
export const HABIT_ACTIVE_WINDOW_DEFAULT = { activeFrom: '09:00', activeTo: '22:00' } as const;
export const HABIT_CHECKIN_BACKFILL_DAYS = 7;
export const HABIT_HEATMAP_MONTHS = 12;
export const HABIT_TIMES_PER_WEEK_MIN = 1;
export const HABIT_TIMES_PER_WEEK_MAX = 7;
export const HABIT_TIMES_PER_MONTH_MIN = 1;
export const HABIT_TIMES_PER_MONTH_MAX = 31;
export const HYDRATION_AMOUNT_MIN_ML = 50;
export const HYDRATION_AMOUNT_MAX_ML = 2000;
export const HYDRATION_DEFAULT_AMOUNT_ML = 250;
export const STORAGE_USER_QUOTA_BYTES = 200 * 1024 * 1024;
export const DATA_EXPORT_TTL_DAYS = 7;
export const DATA_EXPORT_DAILY_MAX = 1;
export const PROFILE_STATUS_MAX_CODE_POINTS = 60;
export const PROFILE_AVATAR_SOURCE_MAX_BYTES = 2 * 1024 * 1024;
export const PROFILE_AVATAR_SOURCE_MAX_EDGE = 4096;
export const PROFILE_AVATAR_EDGE = 256;
export const ACCOUNT_DELETION_GRACE_DAYS = 30;
export const UNVERIFIED_ACCOUNT_PURGE_DAYS = 7;
export const HYDRATION_WATER_INTERVAL_MINUTES = 45;
export const HYDRATION_WATER_DAILY_TARGET = 10;

export const STREAK_MIN_PRODUCTIVE_MINUTES = 25;
export const STREAK_FREEZE_EVERY_DAYS = 7;
export const STREAK_FREEZE_MAX = 2;
export const LEADERBOARD_RATE_MIN_FOCUS_MINUTES = 60;
export const LEADERBOARD_RECOMPUTE_MINUTES = 10;
export const LEADERBOARD_TOP_N = 100;

export const NOTIFICATION_THROTTLE_MAX = 3;
export const NOTIFICATION_THROTTLE_WINDOW_HOURS = 4;
/** Redis claim lifetime for a catalog dedupe key (NR-02); the row stays durable. */
export const NOTIFICATION_DEDUPE_TTL_HOURS = 24;
export const WEB_PUSH_TTL_NORMAL_SECONDS = 3600;
export const WEB_PUSH_TTL_CRITICAL_SECONDS = 86400;
/** Deferred pushes older than this are dropped; the in-app record stays (FR-NTF-07). */
export const NOTIFICATION_DEFERRAL_MAX_HOURS = 12;
/** Email jobs: retries after the first attempt and the exponential backoff base (NR-09). */
export const NOTIFICATION_EMAIL_MAX_RETRIES = 5;
export const NOTIFICATION_EMAIL_BACKOFF_MS = 1000;

export const EVENT_RETENTION_MONTHS = 12;
export const NOTIFICATION_RETENTION_DAYS = 90;
export const PAIRING_RETENTION_DAYS = 1;
export const TOKEN_RETENTION_DAYS = 7;
export const AUTH_SESSION_RETENTION_DAYS = 30;
export const AUDIT_LOG_RETENTION_MONTHS = 24;

/**
 * Analytics limits and insight thresholds (features/analytics.md §4, §4.1).
 */
export const ANALYTICS_MAX_RANGE_DAYS = 366;
export const ANALYTICS_INSIGHTS_MAX = 5;
export const ANALYTICS_INSIGHTS_MIN_MONITORED_SESSIONS = 3;
export const ANALYTICS_INSIGHTS_MONITORED_WINDOW_DAYS = 30;
export const ANALYTICS_BEST_HOUR_MIN_FOCUS_SECONDS = 3600;
/** §4.1: average time-to-first-distraction needs this many violation sessions. */
export const ANALYTICS_SESSIONS_WITH_VIOLATIONS_MIN = 3;
/** §4.1: |Δ productivity| at least this many points emits a trend insight. */
export const ANALYTICS_TREND_MIN_DELTA_POINTS = 5;
/** §4.1: average time to first distraction below this share of a focus phase. */
export const ANALYTICS_SHORTER_FOCUS_MAX_RATIO = 0.5;
export const ANALYTICS_SHORTER_FOCUS_MIN_MINUTES = 15;
export const ANALYTICS_SHORTER_FOCUS_STEP_MINUTES = 5;
/** §4.1: a domain must appear at least this often in the top targets. */
export const ANALYTICS_REPEATED_TARGET_MIN_COUNT = 3;
/** §4.1: best hour holds less than this share of total focus time. */
export const ANALYTICS_BEST_HOUR_MAX_SHARE = 0.3;
/** §4.1: estimates are flagged only with this many completed samples. */
export const ANALYTICS_ESTIMATE_SAMPLE_MIN = 5;
export const ANALYTICS_ESTIMATE_MEDIAN_RATIO_MAX = 1.3;

/** Auth token lifetimes and rate limits (feature-rules §13, architecture/auth.md). */
export const AUTH_ACCESS_TOKEN_SECONDS = 900;
export const AUTH_REFRESH_TOKEN_TTL_DAYS = 30;
export const AUTH_VERIFY_TOKEN_TTL_HOURS = 24;
/** CR-0025: age limit for Firebase reauthentication and its one-use deletion proof. */
export const AUTH_FIREBASE_REAUTH_SECONDS = 300;
export const AUTH_RESET_TOKEN_MINUTES = 30;
export const AUTH_REFRESH_REUSE_GRACE_SECONDS = 10;
export const AUTH_RESEND_COOLDOWN_SECONDS = 60;
export const AUTH_RESEND_DAILY_MAX = 5;
export const AUTH_LOGIN_IP_EMAIL_PER_MINUTE = 5;
export const AUTH_LOGIN_IP_PER_MINUTE = 20;
export const AUTH_REGISTER_IP_PER_HOUR = 5;
export const AUTH_FORGOT_EMAIL_PER_HOUR = 3;
export const AUTH_REFRESH_PER_MINUTE = 30;
/**
 * Authenticated users get relaxed limits (CR-0021): read-only requests are not
 * throttled, write limits are multiplied by this factor, and the refresh
 * rotation limit for a valid auth session uses this multiplied value.
 */
export const AUTH_RATE_AUTHENTICATED_MULTIPLIER = 2;
export const AUTH_TOKEN_BYTES = 32;
export const AUTH_BCRYPT_COST = 12;
/** CR-0039: 8-character single-use extension login token accepted on POST /auth/login. */
export const EXTENSION_LOGIN_TOKEN_LENGTH = 8;
export const EXTENSION_LOGIN_TOKEN_TTL_SECONDS = 300;
export const EXTENSION_LOGIN_TOKEN_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
