import type { NotificationChannel, NotificationType } from '../enums';

export interface NotificationTypeDefinition {
  /** C = critical: cannot be disabled, bypasses DND and throttle. */
  critical: boolean;
  defaultChannels: readonly NotificationChannel[];
  titleKey: string;
  bodyKey: string;
  /** Deep-link template; `{param}` placeholders are filled from notification params. */
  deepLink: string;
  /** Dedupe-key template; `{param}` placeholders are filled from notification params. */
  dedupeKey: string | null;
}

/**
 * The notification catalog (business/notifications.md §2). Every type is
 * defined once here with its criticality, default channels and i18n keys.
 */
export const NOTIFICATION_TYPE_DEFINITIONS: Record<NotificationType, NotificationTypeDefinition> = {
  EMAIL_VERIFICATION: {
    critical: true,
    defaultChannels: ['EMAIL'],
    titleKey: 'notifications.emailVerification.title',
    bodyKey: 'notifications.emailVerification.body',
    deepLink: '/verify-email?token={token}',
    dedupeKey: null,
  },
  PASSWORD_RESET: {
    critical: true,
    defaultChannels: ['EMAIL'],
    titleKey: 'notifications.passwordReset.title',
    bodyKey: 'notifications.passwordReset.body',
    deepLink: '/reset-password?token={token}',
    dedupeKey: null,
  },
  PASSWORD_CHANGED: {
    critical: true,
    defaultChannels: ['EMAIL'],
    titleKey: 'notifications.passwordChanged.title',
    bodyKey: 'notifications.passwordChanged.body',
    deepLink: '/settings/security',
    dedupeKey: null,
  },
  ACCOUNT_DELETION_SCHEDULED: {
    critical: true,
    defaultChannels: ['EMAIL'],
    titleKey: 'notifications.accountDeletionScheduled.title',
    bodyKey: 'notifications.accountDeletionScheduled.body',
    deepLink: '/settings/privacy',
    dedupeKey: null,
  },
  ACCOUNT_DELETION_CANCELLED: {
    critical: true,
    defaultChannels: ['EMAIL'],
    titleKey: 'notifications.accountDeletionCancelled.title',
    bodyKey: 'notifications.accountDeletionCancelled.body',
    deepLink: '/settings/privacy',
    dedupeKey: null,
  },
  GOAL_ACHIEVED: {
    critical: false,
    defaultChannels: ['IN_APP', 'WEB_PUSH', 'ANDROID_PUSH'],
    titleKey: 'notifications.goalAchieved.title',
    bodyKey: 'notifications.goalAchieved.body',
    deepLink: '/analytics',
    dedupeKey: 'GOAL_ACHIEVED:{period}:{periodStart}',
  },
  SESSION_HOST_LOST: {
    critical: true,
    defaultChannels: ['IN_APP', 'WEB_PUSH', 'ANDROID_PUSH'],
    titleKey: 'notifications.sessionHostLost.title',
    bodyKey: 'notifications.sessionHostLost.body',
    deepLink: '/focus',
    dedupeKey: 'SESSION_HOST_LOST:{sessionId}',
  },
  SESSION_ABANDONED: {
    critical: false,
    defaultChannels: ['IN_APP'],
    titleKey: 'notifications.sessionAbandoned.title',
    bodyKey: 'notifications.sessionAbandoned.body',
    deepLink: '/history',
    dedupeKey: 'SESSION_ABANDONED:{sessionId}',
  },
  AI_QUOTA_EXCEEDED: {
    critical: false,
    defaultChannels: ['IN_APP'],
    titleKey: 'notifications.aiQuotaExceeded.title',
    bodyKey: 'notifications.aiQuotaExceeded.body',
    deepLink: '/settings/monitoring',
    dedupeKey: 'AI_QUOTA:{feature}:{localDate}',
  },
  DATA_EXPORT_READY: {
    critical: false,
    defaultChannels: ['IN_APP', 'EMAIL'],
    titleKey: 'notifications.dataExportReady.title',
    bodyKey: 'notifications.dataExportReady.body',
    deepLink: '/settings/privacy',
    dedupeKey: 'EXPORT:{exportId}',
  },
  DEVICE_PAIRED: {
    critical: false,
    defaultChannels: ['IN_APP'],
    titleKey: 'notifications.devicePaired.title',
    bodyKey: 'notifications.devicePaired.body',
    deepLink: '/settings/devices',
    dedupeKey: 'DEVICE_PAIRED:{deviceId}',
  },
  LOCKDOWN_FAILED: {
    critical: true,
    defaultChannels: ['IN_APP'],
    titleKey: 'notifications.lockdownFailed.title',
    bodyKey: 'notifications.lockdownFailed.body',
    deepLink: '/settings/blocking',
    dedupeKey: 'LOCKDOWN_FAILED:{sessionId}:{deviceId}',
  },
  TASK_BLOCK_STARTING: {
    critical: false,
    defaultChannels: ['WEB_PUSH', 'ANDROID_PUSH'],
    titleKey: 'notifications.taskBlockStarting.title',
    bodyKey: 'notifications.taskBlockStarting.body',
    deepLink: '/calendar',
    dedupeKey: 'BLOCK_START:{taskBlockId}',
  },
  LARGE_TASK_ANALYZED: {
    critical: false,
    defaultChannels: ['IN_APP', 'WEB_PUSH', 'ANDROID_PUSH'],
    titleKey: 'notifications.largeTaskAnalyzed.title',
    bodyKey: 'notifications.largeTaskAnalyzed.body',
    deepLink: '/planner/{largeTaskId}',
    dedupeKey: 'AI_JOB:{jobId}',
  },
  LARGE_TASK_ANALYSIS_FAILED: {
    critical: false,
    defaultChannels: ['IN_APP'],
    titleKey: 'notifications.largeTaskAnalysisFailed.title',
    bodyKey: 'notifications.largeTaskAnalysisFailed.body',
    deepLink: '/planner/{largeTaskId}',
    dedupeKey: 'AI_JOB:{jobId}',
  },
  SCHEDULE_UPDATED: {
    critical: false,
    defaultChannels: ['IN_APP'],
    titleKey: 'notifications.scheduleUpdated.title',
    bodyKey: 'notifications.scheduleUpdated.body',
    deepLink: '/calendar',
    dedupeKey: 'SCHEDULE_UPDATED:{localDate}',
  },
  DEADLINE_APPROACHING: {
    critical: false,
    defaultChannels: ['IN_APP', 'WEB_PUSH', 'ANDROID_PUSH'],
    titleKey: 'notifications.deadlineApproaching.title',
    bodyKey: 'notifications.deadlineApproaching.body',
    deepLink: '/planner/{largeTaskId}',
    dedupeKey: 'DEADLINE:{largeTaskId}:{daysBefore}',
  },
  ACHIEVEMENT_UNLOCKED: {
    critical: false,
    defaultChannels: ['IN_APP', 'WEB_PUSH', 'ANDROID_PUSH'],
    titleKey: 'notifications.achievementUnlocked.title',
    bodyKey: 'notifications.achievementUnlocked.body',
    deepLink: '/achievements',
    dedupeKey: 'ACHIEVEMENT:{key}',
  },
  STREAK_AT_RISK: {
    critical: false,
    defaultChannels: ['WEB_PUSH', 'ANDROID_PUSH'],
    titleKey: 'notifications.streakAtRisk.title',
    bodyKey: 'notifications.streakAtRisk.body',
    deepLink: '/dashboard',
    dedupeKey: 'STREAK_RISK:{localDate}',
  },
  STREAK_FREEZE_USED: {
    critical: false,
    defaultChannels: ['IN_APP'],
    titleKey: 'notifications.streakFreezeUsed.title',
    bodyKey: 'notifications.streakFreezeUsed.body',
    deepLink: '/dashboard',
    dedupeKey: 'STREAK_FREEZE:{localDate}',
  },
  ROOM_HOST_TRANSFERRED: {
    critical: false,
    defaultChannels: ['IN_APP'],
    titleKey: 'notifications.roomHostTransferred.title',
    bodyKey: 'notifications.roomHostTransferred.body',
    deepLink: '/rooms/{roomId}',
    dedupeKey: 'ROOM_HOST:{roomId}:{userId}',
  },
};
