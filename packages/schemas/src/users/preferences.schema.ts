import {
  ALERT_TYPES,
  HAND_IDLE_DEFAULT,
  HAND_IDLE_MAX,
  HAND_IDLE_MIN,
  HAND_SOURCES,
  MEDIA_KINDS,
  MONITORING_COMPONENTS,
  normalizeYoutubeVideoId,
  NOTIFICATION_CHANNELS,
  NOTIFICATION_TYPES,
  PLAN_MAX_DAILY_MINUTES_MAX,
  PLAN_MAX_DAILY_MINUTES_MIN,
  PLAN_PREFERRED_BLOCK_MINUTES_MAX,
  PLAN_PREFERRED_BLOCK_MINUTES_MIN,
  SCREEN_HEARTBEAT_SECONDS,
  VIOLATION_GRACE_DEFAULT,
  VIOLATION_GRACE_MAX,
  VIOLATION_GRACE_MIN,
} from '@fokuslah/shared';
import { z } from 'zod';
import { LocaleSchema, ThemeSchema, TimezoneSchema } from '../common/primitives.schema';
import { isoDateTime } from '../common/iso-datetime';
import { TimerConfigSchema } from '../common/timer-config.schema';

const LocalTimeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Expected HH:mm');

export const WeekStartSchema = z.enum(['MONDAY', 'SUNDAY']);

export const NotificationSettingsSchema = z.object({
  soundId: z.string().min(1),
  volume: z.number().int().min(0).max(100),
  types: z.partialRecord(
    z.enum(NOTIFICATION_TYPES),
    z.partialRecord(z.enum(NOTIFICATION_CHANNELS), z.boolean()),
  ),
});

export const FocusDefaultsSchema = TimerConfigSchema;

export const MonitoringDefaultsSchema = z.object({
  components: z.array(z.enum(MONITORING_COMPONENTS)),
  handSource: z.enum(HAND_SOURCES),
  violationGraceSeconds: z.number().int().min(VIOLATION_GRACE_MIN).max(VIOLATION_GRACE_MAX),
  autoPauseOnViolation: z.boolean(),
  handIdleThresholdSeconds: z.number().int().min(HAND_IDLE_MIN).max(HAND_IDLE_MAX),
  screenHeartbeatSeconds: z.number().int().positive().max(SCREEN_HEARTBEAT_SECONDS),
  alertTypes: z.array(z.enum(ALERT_TYPES)),
});

export const HydrationSettingsSchema = z.object({
  enabled: z.boolean(),
  intervalMinutes: z.number().int().min(15).max(180),
  activeFrom: LocalTimeSchema,
  activeTo: LocalTimeSchema,
  onlyDuringSessions: z.boolean(),
});

export const AmbienceSettingsSchema = z.object({
  musicAssetId: z.uuid().nullable(),
  musicVolume: z.number().int().min(0).max(100),
  backgroundAssetId: z.uuid().nullable(),
  // TODO(BR-TLS-06): store the 11-char video id, not a URL. The docs disagree
  // between domain-model §2.2 (`backgroundYoutubeUrl`) and BR-TLS-06; resolve
  // via a change request before ambience ships.
  backgroundYoutubeUrl: z
    .string()
    .max(500)
    .nullable()
    .transform((value, ctx) => {
      if (value === null) return null;
      const videoId = normalizeYoutubeVideoId(value);
      if (!videoId) {
        ctx.addIssue({ code: 'custom', message: 'Use a supported YouTube link' });
        return z.NEVER;
      }
      return videoId;
    }),
});

export const PlanningSettingsSchema = z.object({
  maxDailyPlannedMinutes: z
    .number()
    .int()
    .min(PLAN_MAX_DAILY_MINUTES_MIN)
    .max(PLAN_MAX_DAILY_MINUTES_MAX),
  preferredBlockMinutes: z
    .number()
    .int()
    .min(PLAN_PREFERRED_BLOCK_MINUTES_MIN)
    .max(PLAN_PREFERRED_BLOCK_MINUTES_MAX),
  minGapMinutes: z.number().int().min(0).max(60),
});

/** `GET /users/me/preferences` (FR-USR-03, domain-model §2.2). */
export const UserPreferencesSchema = z.object({
  locale: LocaleSchema,
  timezone: TimezoneSchema,
  weekStartsOn: WeekStartSchema,
  theme: ThemeSchema,
  notificationSettings: NotificationSettingsSchema,
  focusDefaults: FocusDefaultsSchema,
  monitoringDefaults: MonitoringDefaultsSchema,
  hydration: HydrationSettingsSchema,
  ambience: AmbienceSettingsSchema,
  monitoringConsentAt: isoDateTime().nullable(),
  screenConsentAt: isoDateTime().nullable(),
  browserEnrichmentConsentAt: isoDateTime().nullable(),
  browserNudgesEnabled: z.boolean(),
  leaderboardOptIn: z.boolean(),
  publicDisplayName: z.string().min(3).max(24).nullable(),
  shareFocusStatusInRooms: z.boolean(),
  planning: PlanningSettingsSchema,
});

export type UserPreferences = z.infer<typeof UserPreferencesSchema>;

/** Deep-partial PATCH document (FR-USR-03). */
export const UpdateUserPreferencesSchema = z
  .strictObject({
    locale: LocaleSchema.optional(),
    timezone: TimezoneSchema.optional(),
    weekStartsOn: WeekStartSchema.optional(),
    theme: ThemeSchema.optional(),
    notificationSettings: NotificationSettingsSchema.partial().strict().optional(),
    focusDefaults: FocusDefaultsSchema.partial().strict().optional(),
    monitoringDefaults: MonitoringDefaultsSchema.partial().strict().optional(),
    hydration: HydrationSettingsSchema.partial().strict().optional(),
    ambience: AmbienceSettingsSchema.partial().strict().optional(),
    browserNudgesEnabled: z.boolean().optional(),
    planning: PlanningSettingsSchema.partial().strict().optional(),
  })
  // P4 fields are not writable until the social phase (AGENTS.md §6.6).
  .superRefine((value, ctx) => {
    for (const key of ['leaderboardOptIn', 'publicDisplayName', 'shareFocusStatusInRooms']) {
      if (key in value) {
        ctx.addIssue({ code: 'custom', path: [key], message: 'Not available before Phase 4' });
      }
    }
  });

export type UpdateUserPreferencesInput = z.infer<typeof UpdateUserPreferencesSchema>;

export const DEFAULT_PREFERENCES = {
  locale: 'en',
  timezone: 'Asia/Kuala_Lumpur',
  weekStartsOn: 'MONDAY',
  theme: 'SYSTEM',
  notificationSettings: {
    soundId: 'chime-soft',
    volume: 70,
    types: {
      GOAL_ACHIEVED: { IN_APP: true, WEB_PUSH: true, ANDROID_PUSH: true },
      SESSION_ABANDONED: { IN_APP: true },
      AI_QUOTA_EXCEEDED: { IN_APP: true },
      DATA_EXPORT_READY: { IN_APP: true, EMAIL: true },
      DEVICE_PAIRED: { IN_APP: true },
      TASK_BLOCK_STARTING: { WEB_PUSH: true, ANDROID_PUSH: true },
      LARGE_TASK_ANALYZED: { IN_APP: true, WEB_PUSH: true, ANDROID_PUSH: true },
      LARGE_TASK_ANALYSIS_FAILED: { IN_APP: true },
      SCHEDULE_UPDATED: { IN_APP: true },
      DEADLINE_APPROACHING: { IN_APP: true, WEB_PUSH: true, ANDROID_PUSH: true },
      ACHIEVEMENT_UNLOCKED: { IN_APP: true, WEB_PUSH: false, ANDROID_PUSH: false },
      STREAK_AT_RISK: { WEB_PUSH: true, ANDROID_PUSH: true },
      STREAK_FREEZE_USED: { IN_APP: true },
      ROOM_HOST_TRANSFERRED: { IN_APP: true },
    },
  },
  focusDefaults: {
    preset: 'CLASSIC',
    focusMinutes: 25,
    shortBreakMinutes: 5,
    longBreakMinutes: 15,
    cyclesBeforeLongBreak: 4,
    plannedCycles: 4,
    autoStartBreaks: true,
    autoStartFocus: false,
  },
  monitoringDefaults: {
    components: [],
    handSource: 'WEBCAM',
    violationGraceSeconds: VIOLATION_GRACE_DEFAULT,
    autoPauseOnViolation: true,
    handIdleThresholdSeconds: HAND_IDLE_DEFAULT,
    screenHeartbeatSeconds: SCREEN_HEARTBEAT_SECONDS,
    alertTypes: ['SOUND', 'OVERLAY'],
  },
  hydration: {
    enabled: false,
    intervalMinutes: 45,
    activeFrom: '09:00',
    activeTo: '22:00',
    onlyDuringSessions: false,
  },
  ambience: {
    musicAssetId: null,
    musicVolume: 50,
    backgroundAssetId: null,
    backgroundYoutubeUrl: null,
  },
  browserNudgesEnabled: false,
  leaderboardOptIn: false,
  publicDisplayName: null,
  shareFocusStatusInRooms: false,
  planning: {
    maxDailyPlannedMinutes: 360,
    preferredBlockMinutes: 50,
    minGapMinutes: 10,
  },
} satisfies Omit<
  UserPreferences,
  'monitoringConsentAt' | 'screenConsentAt' | 'browserEnrichmentConsentAt'
>;
