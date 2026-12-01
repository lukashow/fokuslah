import { Inject, Injectable, Logger } from '@nestjs/common';
import { compare, hash } from 'bcrypt';
import { z } from 'zod';
import {
  AUTH_BCRYPT_COST,
  CONSENT_VERSION,
  GOAL_PERIODS,
  USER_CATEGORIES,
  getPeriodBounds,
  type ConsentType,
  type GoalPeriod,
} from '@fokuslah/shared';
import {
  GoalsSchema,
  UpdateGoalsSchema,
  UserPreferencesSchema,
  type Goals,
  type Me,
  type OnboardingStepInput,
  type UpdateMeInput,
  type UpdateUserPreferencesInput,
} from '@fokuslah/schemas';
import { AppException } from '../../common/errors/app.exception';
import { Clock } from '../../common/clock/clock';
import { API_ENV, type ApiEnv } from '../../config/env';
import { RealtimeEmitter } from '../../infrastructure/realtime/realtime-emitter';
import { AuthRepository } from '../auth/auth.repository';
import { NotificationsService } from '../notifications/notifications.service';
import { UsersRepository, type PreferencesRow, type UserRow } from './users.repository';
import { localDateIn, mergePreferences, nextStepOf } from './users.rules';

type PreferencesDocument = z.input<typeof UserPreferencesSchema>;
type MeResponse = Me;

const OnboardingCategoryData = z.object({ category: z.enum(USER_CATEGORIES) });
const OnboardingGoalsData = z.object({ goals: UpdateGoalsSchema });

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    private readonly repository: UsersRepository,
    private readonly authRepository: AuthRepository,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeEmitter,
    private readonly clock: Clock,
    @Inject(API_ENV) private readonly env: ApiEnv,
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
    await this.requireRecord(userId);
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
    const merged = mergePreferences(this.toPreferencesDocument(current), patch);
    // Re-validate the whole document: a valid patch must still leave a valid model.
    const next = UserPreferencesSchema.parse(merged);
    const row = await this.repository.updatePreferences(userId, {
      ...next,
      weekStartsOn: next.weekStartsOn,
    });
    this.realtime.toUser(userId, 'user:updated', { changed: ['preferences'] });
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
    await this.evaluateAchievements(userId, goals, preferences);
    this.realtime.toUser(userId, 'user:updated', { changed: ['goals'] });
    return goals;
  }

  async onboarding(userId: string, input: OnboardingStepInput): Promise<MeResponse> {
    await this.requireRecord(userId);
    const now = this.clock.now();
    switch (input.step) {
      case 'CATEGORY': {
        const data = OnboardingCategoryData.safeParse(input.data);
        if (!data.success) throw new AppException('VALIDATION_FAILED');
        await this.repository.updateProfile(userId, { userCategory: data.data.category });
        break;
      }
      case 'GOALS': {
        const data = OnboardingGoalsData.safeParse(input.data);
        if (!data.success) throw new AppException('VALIDATION_FAILED');
        await this.replaceGoals(userId, data.data.goals);
        break;
      }
      case 'WEEK':
      case 'PERMISSIONS':
      case 'PAIRING':
        // Optional or persisted through their own endpoints (calendar, consents, devices).
        break;
      case 'FIRST_SESSION':
        await this.repository.completeOnboarding(userId, now);
        break;
    }
    this.realtime.toUser(userId, 'user:updated', { changed: ['profile'] });
    return this.me(userId);
  }

  async setConsent(userId: string, type: ConsentType): Promise<void> {
    await this.requirePreferences(userId);
    await this.repository.setConsent(userId, type, this.clock.now(), CONSENT_VERSION);
  }

  async clearConsent(userId: string, type: ConsentType): Promise<void> {
    await this.requirePreferences(userId);
    await this.repository.clearConsent(userId, type);
  }

  /** FR-USR-09: verify the current password, rotate, revoke other sessions, notify. */
  async changePassword(
    userId: string,
    currentSessionId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    const user = await this.authRepository.findUserById(userId);
    const valid = user && (await compare(currentPassword, user.passwordHash).catch(() => false));
    if (!user || !valid) throw new AppException('AUTH_INVALID_CREDENTIALS');
    const now = this.clock.now();
    const passwordHash = await hash(newPassword, this.env.BCRYPT_COST ?? AUTH_BCRYPT_COST);
    await this.authRepository.updateUserPassword(userId, passwordHash, now);
    await this.authRepository.revokeOtherUserSessions(userId, currentSessionId, 'PASSWORD_CHANGED');
    await this.authRepository.insertAudit({
      userId,
      actorRole: 'USER',
      action: 'AUTH_PASSWORD_CHANGED',
      entity: 'USER',
      entityId: userId,
    });
    await this.notifications.notify({ userId, type: 'PASSWORD_CHANGED' });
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
      role: user.role,
      status: user.status,
      emailVerified: user.emailVerifiedAt !== null,
      userCategory: user.userCategory,
      onboardingCompleted: completed,
      onboarding: { completed, nextStep: nextStepOf(user, periods) },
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
      weekStartsOn: preferences.weekStartsOn,
      theme: preferences.theme,
      notificationSettings: preferences.notificationSettings,
      focusDefaults: preferences.focusDefaults,
      monitoringDefaults: preferences.monitoringDefaults,
      hydration: preferences.hydration,
      ambience: preferences.ambience,
      monitoringConsentAt: preferences.monitoringConsentAt,
      screenConsentAt: preferences.screenConsentAt,
      browserEnrichmentConsentAt: preferences.browserEnrichmentConsentAt,
      browserNudgesEnabled: preferences.browserNudgesEnabled,
      leaderboardOptIn: preferences.leaderboardOptIn,
      publicDisplayName: preferences.publicDisplayName,
      shareFocusStatusInRooms: preferences.shareFocusStatusInRooms,
      planning: preferences.planning,
    };
  }
}

function goalKey(period: GoalPeriod): keyof Goals {
  return period === 'DAILY' ? 'daily' : period === 'WEEKLY' ? 'weekly' : 'monthly';
}

function toGoals(rows: { period: GoalPeriod; targetMinutes: number }[]): Goals {
  const goals: Goals = { daily: null, weekly: null, monthly: null };
  for (const row of rows) goals[goalKey(row.period)] = row.targetMinutes;
  return goals;
}
