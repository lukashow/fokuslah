import {
  ALERT_TYPES,
  HAND_IDLE_DEFAULT,
  HAND_SOURCES,
  MONITORING_COMPONENTS,
  NOTIFICATION_CHANNELS,
  NOTIFICATION_TYPES,
  PLAN_MAX_DAILY_MINUTES_MAX,
  PLAN_MAX_DAILY_MINUTES_MIN,
  PLAN_PREFERRED_BLOCK_MINUTES_MAX,
  PLAN_PREFERRED_BLOCK_MINUTES_MIN,
  SCREEN_CHECK_INTERVAL_DEFAULT,
  VIOLATION_GRACE_DEFAULT,
} from '@fokuslah/shared';
import { z } from 'zod';
import { TimerConfigSchema } from '../common/timer-config.schema';
import { LocaleSchema, ThemeSchema, TimezoneSchema, WeekdaySchema } from './me.schema';

const LocalTimeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Expected HH:mm');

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
  violationGraceSeconds: z.number().int().min(5).max(60),
  autoPauseOnViolation: z.boolean(),
  handIdleThresholdSeconds: z.number().int().min(30).max(600),
  screenCheckIntervalSeconds: z.number().int().min(15).max(120),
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
  backgroundYoutubeUrl: z.url().max(500).nullable(),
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
  weekStartsOn: WeekdaySchema,
  theme: ThemeSchema,
  notificationSettings: NotificationSettingsSchema,
  focusDefaults: FocusDefaultsSchema,
  monitoringDefaults: MonitoringDefaultsSchema,
  hydration: HydrationSettingsSchema,
  ambience: AmbienceSettingsSchema,
  monitoringConsentAt: z.iso.datetime().nullable(),
  screenConsentAt: z.iso.datetime().nullable(),
  leaderboardOptIn: z.boolean(),
  publicDisplayName: z.string().min(3).max(24).nullable(),
  shareFocusStatusInRooms: z.boolean(),
  planning: PlanningSettingsSchema,
});

export type UserPreferences = z.infer<typeof UserPreferencesSchema>;

/** Deep-partial PATCH document (FR-USR-03). */
export const UpdateUserPreferencesSchema = z.object({
  locale: LocaleSchema.optional(),
  timezone: TimezoneSchema.optional(),
  weekStartsOn: WeekdaySchema.optional(),
  theme: ThemeSchema.optional(),
  notificationSettings: NotificationSettingsSchema.partial().optional(),
  focusDefaults: FocusDefaultsSchema.partial().optional(),
  monitoringDefaults: MonitoringDefaultsSchema.partial().optional(),
  hydration: HydrationSettingsSchema.partial().optional(),
  ambience: AmbienceSettingsSchema.partial().optional(),
  leaderboardOptIn: z.boolean().optional(),
  publicDisplayName: z.string().min(3).max(24).nullable().optional(),
  shareFocusStatusInRooms: z.boolean().optional(),
  planning: PlanningSettingsSchema.partial().optional(),
});

export type UpdateUserPreferencesInput = z.infer<typeof UpdateUserPreferencesSchema>;

export const DEFAULT_PREFERENCES = {
  locale: 'en',
  theme: 'SYSTEM',
  weekStartsOn: 'MONDAY',
  monitoringDefaults: {
    components: [],
    handSource: 'WEBCAM',
    violationGraceSeconds: VIOLATION_GRACE_DEFAULT,
    autoPauseOnViolation: true,
    handIdleThresholdSeconds: HAND_IDLE_DEFAULT,
    screenCheckIntervalSeconds: SCREEN_CHECK_INTERVAL_DEFAULT,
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
  leaderboardOptIn: false,
  publicDisplayName: null,
  shareFocusStatusInRooms: false,
  planning: {
    maxDailyPlannedMinutes: 360,
    preferredBlockMinutes: 50,
    minGapMinutes: 10,
  },
} as const;
