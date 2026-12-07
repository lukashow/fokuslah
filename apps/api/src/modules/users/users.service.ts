import { Inject, Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import {
  CONSENT_VERSION,
  FOCUS_AIMS,
  GOAL_PERIODS,
  USER_CATEGORIES,
  getElapsedPeriodFraction,
  getPeriodBounds,
  normalizeYoutubeVideoId,
  type ConsentType,
  type GoalPeriod,
} from '@fokuslah/shared';
import {
  DEFAULT_PREFERENCES,
  GoalsSchema,
  UpdateGoalsSchema,
  UpdateMeSchema,
  UserPreferencesSchema,
  type GoalProgress,
  type Goals,
  type Me,
  type OnboardingStepInput,
  type UserPreferences,
  type UpdateMeInput,
  type UpdateUserPreferencesInput,
} from '@fokuslah/schemas';
import { AppException } from '../../common/errors/app.exception';
import { Clock } from '../../common/clock/clock';
import { EnforcementStateService } from '../enforcement/enforcement-state.service';
import { API_ENV, type ApiEnv } from '../../config/env';
import { RealtimeEmitter } from '../../infrastructure/realtime/realtime-emitter';
import { AuthService } from '../auth/auth.service';
import { NotificationsService } from '../notifications/notifications.service';
import { UsersRepository, type PreferencesRow, type UserRow } from './users.repository';
import { localDateIn, mergePreferences, nextStepOf } from './users.rules';

type PreferencesDocument = z.input<typeof UserPreferencesSchema>;
type MeResponse = Me;

const OnboardingCategoryData = z.object({
  category: z.enum(USER_CATEGORIES),
  aims: z.array(z.enum(FOCUS_AIMS)).max(FOCUS_AIMS.length).optional(),
});
const OnboardingGoalsData = z.object({ goals: UpdateGoalsSchema });

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    private readonly repository: UsersRepository,
    private readonly auth: AuthService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeEmitter,
    private readonly clock: Clock,
    @Inject(API_ENV) private readonly env: ApiEnv,
    @Inject(EnforcementStateService)
    private readonly enforcement: Pick<EnforcementStateService, 'changed'>,
  ) {}

  async me(userId: string): Promise<MeResponse> {
    const record = await this.requireRecord(userId);
    const goals = await this.repository.listGoals(userId);
    return this.toMe(
      record.user,
      record.preferences,
      goals.map((goal) => goal.period),
    );
  }

  async updateMe(userId: string, patch: UpdateMeInput): Promise<MeResponse> {
    const { user } = await this.requireRecord(userId);
    if (user.displayNameRequired && patch.displayName !== undefined) {
      const name = UpdateMeSchema.shape.displayName.safeParse(patch.displayName.trim());
      if (!name.success) throw new AppException('VALIDATION_FAILED');
      patch = { ...patch, displayName: name.data };
    }
    await this.repository.updateProfile(userId, patch);
    this.realtime.toUser(userId, 'user:updated', { changed: ['profile'] });
    return this.me(userId);
  }

  async preferences(userId: string): Promise<PreferencesDocument> {
    const preferences = await this.requirePreferences(userId);
    return this.toPreferencesDocument(preferences);
  }

  async updatePreferences(
    userId: string,
    patch: UpdateUserPreferencesInput,
  ): Promise<PreferencesDocument> {
    const current = await this.requirePreferences(userId);
    // BR-TLS-06: persist only the 11-character YouTube id, never the raw URL.
    const normalized: UpdateUserPreferencesInput =
      patch.ambience?.backgroundYoutubeUrl != null
        ? {
            ...patch,
            ambience: {
              ...patch.ambience,
              backgroundYoutubeUrl:
                normalizeYoutubeVideoId(patch.ambience.backgroundYoutubeUrl) ?? null,
            },
          }
        : patch;
    const merged = mergePreferences(this.toPreferencesDocument(current), normalized);
    // Re-validate the whole document: a valid patch must still leave a valid model.
    const next = UserPreferencesSchema.parse(merged);
    // An unrelated PATCH that read the old row must not resurrect a revoked nudge.
    // Keep the validated merged value for each touched JSON column, not the whole stale row.
    const fields = (Object.keys(patch) as (keyof UpdateUserPreferencesInput)[]).filter(
      (key) => patch[key] !== undefined,
    );
    if (!fields.length) return this.toPreferencesDocument(current);
    const row = await this.repository.updatePreferences(
      userId,
      Object.fromEntries(fields.map((key) => [key, next[key]])),
    );
    this.realtime.toUser(userId, 'user:updated', { changed: ['preferences'] });
    if (current.timezone !== row.timezone) await this.enforcement.changed(userId);
    return this.toPreferencesDocument(row);
  }

  async goals(userId: string): Promise<Goals> {
    const rows = await this.repository.listGoals(userId);
    return toGoals(rows);
  }

  async replaceGoals(userId: string, input: Goals): Promise<Goals> {
    const preferences = await this.requirePreferences(userId);
    const goals = GoalsSchema.parse(input);
    await this.repository.replaceGoals(userId, goals);
    await this.enforcement.changed(userId);
    await this.evaluateAchievements(userId, goals, preferences);
    this.realtime.toUser(userId, 'user:updated', { changed: ['goals'] });
    return goals;
  }

  async onboarding(userId: string, input: OnboardingStepInput): Promise<MeResponse> {
    const { user } = await this.requireRecord(userId);
    if (user.displayNameRequired) throw new AppException('VALIDATION_FAILED');
    const now = this.clock.now();
    const nextStep: Partial<Record<OnboardingStepInput['step'], OnboardingStepInput['step']>> = {
      CATEGORY: 'GOALS',
      GOALS: 'WEEK',
      WEEK: 'PERMISSIONS',
      PERMISSIONS: 'BLOCKING',
      BLOCKING: 'PAIRING',
      PAIRING: 'FIRST_SESSION',
    };
    switch (input.step) {
      case 'CATEGORY': {
        const data = OnboardingCategoryData.safeParse(input.data);
        if (!data.success) throw new AppException('VALIDATION_FAILED');
        await this.repository.updateProfile(userId, {
          userCategory: data.data.category,
          focusAims: [...new Set(data.data.aims ?? [])],
        });
        break;
      }
      case 'GOALS': {
        const data = OnboardingGoalsData.safeParse(input.data);
        if (!data.success) throw new AppException('VALIDATION_FAILED');
        // replaceGoals emits the goals change itself.
        await this.replaceGoals(userId, data.data.goals);
        break;
      }
      case 'WEEK':
      case 'PERMISSIONS':
      case 'BLOCKING':
      case 'PAIRING':
        // Optional or persisted through their own endpoints (calendar, consents, devices).
        break;
      case 'FIRST_SESSION':
        await this.repository.completeOnboarding(userId, now);
        this.realtime.toUser(userId, 'user:updated', { changed: ['profile'] });
        break;
    }
    if (input.step !== 'FIRST_SESSION') {
      await this.repository.setOnboardingStep(userId, nextStep[input.step] ?? null);
      this.realtime.toUser(userId, 'user:updated', { changed: ['profile'] });
    }
    return this.me(userId);
  }

  /**
   * FR-USR-13: restart the guided setup from step 1. Only the onboarding
   * markers reset — goals, consents, calendar availability and paired devices
   * stay untouched so "reset" never destroys completed setup.
   */
  async resetOnboarding(userId: string): Promise<MeResponse> {
    await this.requireRecord(userId);
    await this.repository.resetOnboarding(userId);
    this.realtime.toUser(userId, 'user:updated', { changed: ['profile'] });
    return this.me(userId);
  }

  async setConsent(userId: string, type: ConsentType): Promise<void> {
    await this.requirePreferences(userId);
    await this.repository.setConsent(userId, type, this.clock.now(), CONSENT_VERSION);
    this.realtime.toUser(userId, 'user:updated', { changed: ['preferences'] });
  }

  async clearConsent(userId: string, type: ConsentType): Promise<void> {
    await this.requirePreferences(userId);
    await this.repository.clearConsent(userId, type);
    if (type === 'SCREEN_MONITORING') await this.realtime.cancelScreenConsent(userId);
    this.realtime.toUser(userId, 'user:updated', { changed: ['preferences'] });
  }

  /** FR-USR-09: credential handling lives in the auth module. */
  async changePassword(
    userId: string,
    currentSessionId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    await this.auth.changePassword(userId, currentSessionId, currentPassword, newPassword);
  }

  /**
   * BR-GOAL-03: current progress for the DAILY/WEEKLY/MONTHLY windows of a local
   * date. The session summary and analytics reuse this instead of re-deriving it.
   */
  async goalProgress(
    userId: string,
    localDate: string,
  ): Promise<{
    daily: GoalProgress | null;
    weekly: GoalProgress | null;
    monthly: GoalProgress | null;
  }> {
    const result: {
      daily: GoalProgress | null;
      weekly: GoalProgress | null;
      monthly: GoalProgress | null;
    } = { daily: null, weekly: null, monthly: null };
    const [preferences, rows] = await Promise.all([
      this.repository.findPreferences(userId),
      this.repository.listGoals(userId),
    ]);
    if (!preferences) return result;
    const goals = toGoals(rows);
    const weekStartsOn = preferences.weekStartsOn === 'SUNDAY' ? 'SUNDAY' : 'MONDAY';
    const now = this.clock.now();
    for (const period of GOAL_PERIODS) {
      const target = goals[goalKey(period)];
      if (target === null) continue;
      const bounds = getPeriodBounds(period, localDate, weekStartsOn);
      const productiveSeconds = await this.repository.sumProductiveSeconds(
        userId,
        bounds.startDate,
        bounds.endDate,
      );
      const fraction = getElapsedPeriodFraction(period, bounds, now, preferences.timezone);
      const targetSeconds = target * 60;
      result[goalKey(period)] = {
        targetMinutes: target,
        productiveSeconds,
        percent:
          targetSeconds === 0 ? 0 : Math.round((productiveSeconds / targetSeconds) * 1000) / 10,
        onTrack: targetSeconds === 0 || productiveSeconds >= targetSeconds * fraction,
      };
    }
    return result;
  }

  /** BR-GOAL-04: re-evaluate achievements after a session end changed DailyStat. */
  async evaluateGoalAchievements(userId: string): Promise<void> {
    const [preferences, rows] = await Promise.all([
      this.repository.findPreferences(userId),
      this.repository.listGoals(userId),
    ]);
    if (!preferences) return;
    await this.evaluateAchievements(userId, toGoals(rows), preferences);
  }

  private async evaluateAchievements(
    userId: string,
    goals: Goals,
    preferences: PreferencesRow,
  ): Promise<void> {
    const now = this.clock.now();
    const localDate = localDateIn(preferences.timezone, now);
    for (const period of GOAL_PERIODS) {
      const target = goals[goalKey(period)];
      if (target === null) continue;
      const bounds = getPeriodBounds(period, localDate, preferences.weekStartsOn);
      const productiveSeconds = await this.repository.sumProductiveSeconds(
        userId,
        bounds.startDate,
        bounds.endDate,
      );
      if (productiveSeconds < target * 60) continue;
      const created = await this.repository.createAchievement({
        userId,
        period,
        periodStart: bounds.startDate,
        targetMinutes: target,
        achievedAt: now,
      });
      if (!created) continue; // Achievements are never revoked or re-sent (BR-GOAL-04).
      await this.notifications.notify({
        userId,
        type: 'GOAL_ACHIEVED',
        params: { period, periodStart: bounds.startDate },
      });
    }
  }

  private async requireRecord(userId: string) {
    const record = await this.repository.findMe(userId);
    if (!record) {
      this.logger.warn(`User ${userId} has no account record`);
      throw new AppException('UNAUTHENTICATED');
    }
    return record;
  }

  private async requirePreferences(userId: string): Promise<PreferencesRow> {
    const preferences = await this.repository.findPreferences(userId);
    if (!preferences) throw new AppException('UNAUTHENTICATED');
    return preferences;
  }

  private toMe(user: UserRow, preferences: PreferencesRow, periods: GoalPeriod[]): MeResponse {
    const completed = user.onboardingCompletedAt !== null;
    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      pronouns: user.pronouns,
      profileStatus: user.profileStatus,
      hasProfileAvatar: user.profileAvatarId !== null,
      createdAt: user.createdAt.toISOString(),
      role: user.role,
      status: user.status,
      emailVerified: user.emailVerifiedAt !== null,
      ...(user.firebaseUid ? { firebaseSignIn: true as const } : {}),
      ...(user.firebaseUid && user.passwordHash ? { legacyPasswordSignIn: true as const } : {}),
      userCategory: user.userCategory,
      focusAims: user.focusAims.filter((aim): aim is Me['focusAims'][number] =>
        (FOCUS_AIMS as readonly string[]).includes(aim),
      ),
      onboardingCompleted: completed,
      onboarding: {
        completed,
        nextStep: nextStepOf(user, periods),
        ...(user.displayNameRequired ? { displayNameRequired: true as const } : {}),
      },
      preferences: {
        locale: preferences.locale,
        theme: preferences.theme,
        timezone: preferences.timezone,
      },
    };
  }

  private toPreferencesDocument(preferences: PreferencesRow): PreferencesDocument {
    return {
      locale: preferences.locale,
      timezone: preferences.timezone,
      // domain-model §2.2: only MONDAY or SUNDAY is a valid week start.
      weekStartsOn: preferences.weekStartsOn === 'SUNDAY' ? 'SUNDAY' : 'MONDAY',
      theme: preferences.theme,
      notificationSettings: preferences.notificationSettings,
      focusDefaults: preferences.focusDefaults,
      monitoringDefaults: preferences.monitoringDefaults,
      hydration: preferences.hydration,
      // Older jsonb rows predate newer ambience fields; backfill the defaults.
      ambience: completeAmbience(preferences.ambience),
      monitoringConsentAt: preferences.monitoringConsentAt,
      screenConsentAt:
        preferences.screenConsentVersion === CONSENT_VERSION ? preferences.screenConsentAt : null,
      browserEnrichmentConsentAt:
        preferences.browserEnrichmentConsentVersion === CONSENT_VERSION
          ? preferences.browserEnrichmentConsentAt
          : null,
      browserNudgesEnabled: preferences.browserNudgesEnabled,
      leaderboardOptIn: preferences.leaderboardOptIn,
      publicDisplayName: preferences.publicDisplayName,
      shareFocusStatusInRooms: preferences.shareFocusStatusInRooms,
      planning: preferences.planning,
    };
  }
}

/** Stored ambience jsonb may predate fields added after the row was written. */
function completeAmbience(ambience: PreferencesRow['ambience']): UserPreferences['ambience'] {
  const defaults = DEFAULT_PREFERENCES.ambience;
  // Rows written before backgroundScene existed inferred YouTube from the link.
  const inferredScene =
    ambience.backgroundYoutubeUrl && !ambience.backgroundAssetId
      ? 'YOUTUBE'
      : defaults.backgroundScene;
  return {
    ...defaults,
    ...ambience,
    backgroundScene: ambience.backgroundScene ?? inferredScene,
    backgroundSettings: {
      ...defaults.backgroundSettings,
      ...ambience.backgroundSettings,
    },
  };
}

function goalKey(period: GoalPeriod): keyof Goals {
  return period === 'DAILY' ? 'daily' : period === 'WEEKLY' ? 'weekly' : 'monthly';
}

function toGoals(rows: { period: GoalPeriod; targetMinutes: number }[]): Goals {
  const goals: Goals = { daily: null, weekly: null, monthly: null };
  for (const row of rows) goals[goalKey(row.period)] = row.targetMinutes;
  return goals;
}
