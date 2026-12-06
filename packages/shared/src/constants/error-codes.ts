/**
 * The single error-code catalog (architecture/api.md §4). Clients translate by
 * `code`; `defaultMessage` is English for logs and developers.
 */
export const ERROR_CODES = {
  // Generic (architecture/api.md §4.4)
  VALIDATION_FAILED: { status: 400, defaultMessage: 'The request is invalid.' },
  UNAUTHENTICATED: { status: 401, defaultMessage: 'Authentication is required.' },
  FORBIDDEN: { status: 403, defaultMessage: 'You are not allowed to do that.' },
  NOT_FOUND: { status: 404, defaultMessage: 'The resource was not found.' },
  CONFLICT: { status: 409, defaultMessage: 'The request conflicts with the current state.' },
  GONE: { status: 410, defaultMessage: 'The resource is no longer available.' },
  PAYLOAD_TOO_LARGE: { status: 413, defaultMessage: 'The payload is too large.' },
  UNPROCESSABLE: { status: 422, defaultMessage: 'The request cannot be processed.' },
  RATE_LIMITED: { status: 429, defaultMessage: 'Too many requests. Try again later.' },
  INTERNAL_ERROR: { status: 500, defaultMessage: 'An unexpected error occurred.' },
  AI_PROVIDER_UNAVAILABLE: {
    status: 502,
    defaultMessage: 'The AI provider is temporarily unavailable.',
  },
  FEATURE_DISABLED: { status: 404, defaultMessage: 'This feature is not available yet.' },

  // Auth & account
  AUTH_LINK_CONFLICT: {
    status: 409,
    defaultMessage: 'This sign-in method could not be connected.',
  },
  AUTH_EMAIL_TAKEN: { status: 409, defaultMessage: 'An account with this email already exists.' },
  AUTH_TERMS_OUTDATED: {
    status: 400,
    defaultMessage: 'The terms of service changed. Accept them again.',
  },
  AUTH_INVALID_CREDENTIALS: { status: 401, defaultMessage: 'The email or password is incorrect.' },
  AUTH_EMAIL_NOT_VERIFIED: { status: 403, defaultMessage: 'Verify your email before continuing.' },
  AUTH_FIREBASE_SIGNUP_REQUIRED: {
    status: 409,
    defaultMessage: 'Create your Fokuslah! account first.',
  },
  AUTH_ALREADY_VERIFIED: { status: 409, defaultMessage: 'This email is already verified.' },
  AUTH_TOKEN_INVALID: { status: 410, defaultMessage: 'The link is invalid or expired.' },
  AUTH_REFRESH_INVALID: { status: 401, defaultMessage: 'The session is no longer valid.' },
  AUTH_REFRESH_REUSED: {
    status: 401,
    defaultMessage: 'The session was revoked for security reasons.',
  },
  AUTH_SESSION_NOT_FOUND: { status: 404, defaultMessage: 'The session was not found.' },
  ACCOUNT_PENDING_DELETION: { status: 403, defaultMessage: 'The account is pending deletion.' },
  ACCOUNT_NOT_PENDING_DELETION: {
    status: 409,
    defaultMessage: 'The account is not pending deletion.',
  },
  USER_PUBLIC_NAME_TAKEN: { status: 409, defaultMessage: 'This public display name is taken.' },
  USER_PUBLIC_NAME_REQUIRED: { status: 422, defaultMessage: 'A public display name is required.' },
  EXPORT_LIMIT_REACHED: { status: 429, defaultMessage: 'Only one export is allowed per day.' },
  EXPORT_NOT_FOUND: { status: 404, defaultMessage: 'The export was not found.' },
  EXPORT_EXPIRED: { status: 410, defaultMessage: 'The export has expired.' },

  // Focus sessions
  SESSION_ALREADY_ACTIVE: { status: 409, defaultMessage: 'A focus session is already active.' },
  SESSION_NOT_FOUND: { status: 404, defaultMessage: 'The focus session was not found.' },
  SESSION_INVALID_TRANSITION: {
    status: 409,
    defaultMessage: 'That action is not allowed in the current session state.',
  },
  SESSION_NOT_HOST: { status: 403, defaultMessage: 'Only the session host can do that.' },
  SESSION_PHASE_NOT_DUE: { status: 409, defaultMessage: 'The phase is not due yet.' },
  SESSION_NOT_IN_FOCUS: { status: 409, defaultMessage: 'This action requires a focus phase.' },
  SESSION_NOT_ENDED: { status: 409, defaultMessage: 'The session has not ended yet.' },
  SESSION_EXTENSION_LIMIT: {
    status: 400,
    defaultMessage: 'The extension limit for this phase was reached.',
  },
  SESSION_TASK_LIMIT: { status: 400, defaultMessage: 'A session can have at most five tasks.' },
  SESSION_TASK_INVALID: {
    status: 400,
    defaultMessage: 'The selected task cannot be used in a session.',
  },

  // Monitoring
  MONITORING_CONSENT_REQUIRED: {
    status: 422,
    defaultMessage: 'Accept the monitoring disclosure first.',
  },
  CALIBRATION_REQUIRED: { status: 422, defaultMessage: 'A valid calibration profile is required.' },
  CALIBRATION_PROFILE_NOT_FOUND: {
    status: 404,
    defaultMessage: 'The calibration profile was not found.',
  },
  CALIBRATION_PROFILE_LIMIT: {
    status: 409,
    defaultMessage: 'The calibration profile limit was reached.',
  },
  CALIBRATION_PROFILE_NAME_TAKEN: {
    status: 409,
    defaultMessage: 'A calibration profile with this name already exists.',
  },
  SCREEN_IMAGE_INVALID: { status: 400, defaultMessage: 'The screen image is invalid.' },
  SCREEN_EXTENSION_NOT_READY: {
    status: 409,
    defaultMessage: 'The browser extension is not ready for this screen session.',
  },
  DISTRACTION_TARGET_NOT_FOUND: {
    status: 404,
    defaultMessage: 'The distraction target was not found.',
  },
  DISTRACTION_TARGET_EXISTS: {
    status: 409,
    defaultMessage: 'This distraction target already exists.',
  },
  DISTRACTION_TARGET_LIMIT: {
    status: 409,
    defaultMessage: 'The distraction target limit was reached.',
  },
  PAIRING_CODE_INVALID: { status: 410, defaultMessage: 'The pairing code is invalid or expired.' },
  PAIRING_ACCOUNT_MISMATCH: {
    status: 403,
    defaultMessage: 'The pairing code belongs to another account.',
  },
  DEVICE_LIMIT: { status: 409, defaultMessage: 'The device limit was reached.' },
  DEVICE_NOT_FOUND: { status: 404, defaultMessage: 'The device was not found.' },
  COMPANION_OFFER_NOT_FOUND: { status: 404, defaultMessage: 'The companion offer was not found.' },
  COMPANION_OFFER_CLOSED: {
    status: 409,
    defaultMessage: 'The companion offer is no longer open.',
  },

  // Productivity tools
  TASK_NOT_FOUND: { status: 404, defaultMessage: 'The task was not found.' },
  TASK_LIMIT: { status: 409, defaultMessage: 'The task limit was reached.' },
  TASK_INVALID_STATUS: {
    status: 409,
    defaultMessage: 'The task status does not allow this action.',
  },
  HABIT_NOT_FOUND: { status: 404, defaultMessage: 'The habit was not found.' },
  HABIT_LIMIT: { status: 409, defaultMessage: 'The habit limit was reached.' },
  HABIT_CHECKIN_DATE_INVALID: {
    status: 400,
    defaultMessage: 'Habit check-ins must be within the last seven days and not in the future.',
  },
  HABIT_CHECKIN_NOT_FOUND: {
    status: 404,
    defaultMessage: 'No habit check-in exists on that date.',
  },

  // Calendar
  CALENDAR_EVENT_NOT_FOUND: { status: 404, defaultMessage: 'The calendar event was not found.' },
  CALENDAR_RANGE_TOO_LARGE: {
    status: 400,
    defaultMessage: 'Calendar queries are limited to 62 days.',
  },
  CALENDAR_SLOT_CONFLICT: {
    status: 409,
    defaultMessage: 'That time overlaps another calendar item.',
  },
  AVAILABILITY_OVERLAP: { status: 409, defaultMessage: 'Availability windows cannot overlap.' },
  AVAILABILITY_LIMIT: { status: 409, defaultMessage: 'The availability window limit was reached.' },
  FIXED_BLOCK_NOT_FOUND: { status: 404, defaultMessage: 'The fixed block was not found.' },
  FIXED_BLOCK_LIMIT: { status: 409, defaultMessage: 'The fixed block limit was reached.' },
  FIXED_EXTRACTION_LIMIT: {
    status: 429,
    defaultMessage: 'The daily fixed-commitment extraction limit was reached.',
  },
  FLEXIBLE_BLOCK_NOT_FOUND: { status: 404, defaultMessage: 'The flexible block was not found.' },
  FLEXIBLE_BLOCK_LIMIT: { status: 409, defaultMessage: 'The flexible block limit was reached.' },
  FLEXIBLE_PLACEMENT_NOT_FOUND: {
    status: 404,
    defaultMessage: 'The flexible placement was not found.',
  },
  TASK_BLOCK_NOT_FOUND: { status: 404, defaultMessage: 'The task block was not found.' },
  TASK_BLOCK_OVERLAP: { status: 409, defaultMessage: 'Task blocks cannot overlap.' },
  TASK_BLOCK_INVALID_STATUS: {
    status: 409,
    defaultMessage: 'The task block status does not allow this action.',
  },

  // Analytics
  ANALYTICS_RANGE_TOO_LARGE: {
    status: 400,
    defaultMessage: 'Analytics queries are limited in range.',
  },

  // Notifications
  NOTIFICATION_NOT_FOUND: { status: 404, defaultMessage: 'The notification was not found.' },
  PUSH_SUBSCRIPTION_NOT_FOUND: {
    status: 404,
    defaultMessage: 'The push subscription was not found.',
  },

  // Enforcement (P2)
  ALLOWLIST_ENTRY_EXISTS: { status: 409, defaultMessage: 'This domain is already allowlisted.' },
  ALLOWLIST_LIMIT: { status: 409, defaultMessage: 'The allowlist limit was reached.' },
  ANDROID_RULE_LIMIT: { status: 409, defaultMessage: 'The Android app rule limit was reached.' },
  PRESET_NOT_FOUND: { status: 404, defaultMessage: 'The preset was not found.' },
  PRESET_ACTIVE: { status: 409, defaultMessage: 'An active preset cannot be deleted.' },
  ENFORCEMENT_DAILY_GOAL_REQUIRED: {
    status: 422,
    defaultMessage: 'Daily accountability requires a daily goal.',
  },
  ENFORCEMENT_PHRASE_MISMATCH: {
    status: 400,
    defaultMessage: 'The confirmation phrase does not match.',
  },
  ENFORCEMENT_UNLOCK_LIMIT: { status: 429, defaultMessage: 'The daily unlock limit was reached.' },
  ENFORCEMENT_UNLOCK_NOT_ALLOWED: {
    status: 403,
    defaultMessage: 'An unlock is not allowed right now.',
  },

  // AI planner (P3)
  AI_QUOTA_EXCEEDED: { status: 429, defaultMessage: 'The AI quota was exceeded.' },
  AI_INVALID_OUTPUT: { status: 502, defaultMessage: 'The AI provider returned an invalid result.' },
  AI_JOB_NOT_FOUND: { status: 404, defaultMessage: 'The AI job was not found.' },
  AI_JOB_ALREADY_RUNNING: { status: 409, defaultMessage: 'An AI job is already running.' },
  LARGE_TASK_NOT_FOUND: { status: 404, defaultMessage: 'The large task was not found.' },
  LARGE_TASK_LIMIT: { status: 409, defaultMessage: 'The large task limit was reached.' },
  LARGE_TASK_INVALID_STATE: {
    status: 409,
    defaultMessage: 'The large task state does not allow this action.',
  },
  LARGE_TASK_DEADLINE_UNCONFIRMED: {
    status: 422,
    defaultMessage: 'Confirm the deadline before scheduling.',
  },
  LARGE_TASK_DEADLINE_IN_PAST: {
    status: 422,
    defaultMessage: 'The deadline must be in the future.',
  },
  LARGE_TASK_NO_ITEMS: {
    status: 422,
    defaultMessage: 'Accept at least one item before scheduling.',
  },
  DOCUMENT_NOT_FOUND: { status: 404, defaultMessage: 'The document was not found.' },
  DOCUMENT_LIMIT: { status: 409, defaultMessage: 'The document limit was reached.' },
  DOCUMENT_TOO_LARGE: { status: 413, defaultMessage: 'The document is too large.' },
  DOCUMENT_TYPE_UNSUPPORTED: {
    status: 422,
    defaultMessage: 'This document type is not supported.',
  },
  STORAGE_QUOTA_EXCEEDED: { status: 413, defaultMessage: 'The storage quota was exceeded.' },

  // Social (P4)
  ROOM_NOT_FOUND: { status: 404, defaultMessage: 'The room was not found.' },
  ROOM_FULL: { status: 409, defaultMessage: 'The room is full.' },
  ROOM_CLOSED: { status: 409, defaultMessage: 'The room is closed.' },
  ROOM_INVITE_INVALID: { status: 410, defaultMessage: 'The invite code is invalid.' },
  ROOM_FORBIDDEN: { status: 403, defaultMessage: 'You cannot do that in this room.' },
  ROOM_ALREADY_JOINED: { status: 409, defaultMessage: 'You are already in a room.' },
  ROOM_TIMER_INVALID_TRANSITION: {
    status: 409,
    defaultMessage: 'The room timer does not allow this action.',
  },
  LEADERBOARD_NOT_ELIGIBLE: {
    status: 403,
    defaultMessage: 'You are not eligible for the leaderboard.',
  },
} as const satisfies Record<string, { status: number; defaultMessage: string }>;

export type ErrorCode = keyof typeof ERROR_CODES;
