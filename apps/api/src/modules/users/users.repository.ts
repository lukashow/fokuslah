import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gte, lte, sql } from 'drizzle-orm';
import {
  dailyStats,
  enforcementSettings,
  goalAchievements,
  productivityGoals,
  userPreferences,
  users,
  type Database,
} from '@fokuslah/db';
import type { ConsentType, FocusAim, GoalPeriod, Locale, UserCategory } from '@fokuslah/shared';
import type { ProfileStatus, UpdateUserPreferencesInput, UserPreferences } from '@fokuslah/schemas';
import { DB } from '../../infrastructure/database/database.module';

export type UserRow = typeof users.$inferSelect;
export type PreferencesRow = typeof userPreferences.$inferSelect;
export type GoalRow = typeof productivityGoals.$inferSelect;

export interface MeRecord {
  user: UserRow;
  preferences: PreferencesRow;
}

export type PreferenceUpdate = Partial<Pick<UserPreferences, keyof UpdateUserPreferencesInput>>;

@Injectable()
export class UsersRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  async findMe(userId: string): Promise<MeRecord | undefined> {
    const [row] = await this.db
      .select({ user: users, preferences: userPreferences })
      .from(users)
      .innerJoin(userPreferences, eq(userPreferences.userId, users.id))
      .where(eq(users.id, userId))
      .limit(1);
    return row;
  }

  async updateProfile(
    userId: string,
    patch: {
      displayName?: string;
      pronouns?: string | null;
      profileStatus?: ProfileStatus;
      userCategory?: UserCategory | null;
      focusAims?: FocusAim[];
    },
  ): Promise<UserRow | undefined> {
    if (Object.keys(patch).length === 0) {
      const [row] = await this.db.select().from(users).where(eq(users.id, userId)).limit(1);
      return row;
    }
    const [row] = await this.db
      .update(users)
      .set({ ...patch, ...(patch.displayName === undefined ? {} : { displayNameRequired: false }) })
      .where(eq(users.id, userId))
      .returning();
    return row;
  }

  async findPreferences(userId: string): Promise<PreferencesRow | undefined> {
    const [row] = await this.db
      .select()
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId))
      .limit(1);
    return row;
  }

  async updatePreferences(userId: string, next: PreferenceUpdate): Promise<PreferencesRow> {
    const [row] = await this.db
      .update(userPreferences)
      .set(next)
      .where(eq(userPreferences.userId, userId))
      .returning();
    return row;
  }

  async listGoals(userId: string): Promise<GoalRow[]> {
    return this.db.select().from(productivityGoals).where(eq(productivityGoals.userId, userId));
  }

  /**
   * FR-USR-06 / BR-GOAL-06: replaces all three targets. Deleting the DAILY goal
   * disables Daily Accountability in the same transaction.
   */
  async replaceGoals(
    userId: string,
    goals: { daily: number | null; weekly: number | null; monthly: number | null },
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.delete(productivityGoals).where(eq(productivityGoals.userId, userId));
      const rows = (
        [
          ['DAILY', goals.daily],
          ['WEEKLY', goals.weekly],
          ['MONTHLY', goals.monthly],
        ] as [GoalPeriod, number | null][]
      )
        .filter((entry): entry is [GoalPeriod, number] => entry[1] !== null)
        .map(([period, targetMinutes]) => ({ userId, period, targetMinutes }));
      if (rows.length > 0) await tx.insert(productivityGoals).values(rows);
      if (goals.daily === null) {
        await tx
          .update(enforcementSettings)
          .set({ dailyAccountabilityEnabled: false, androidDailyEnabled: false })
          .where(eq(enforcementSettings.userId, userId));
      }
    });
  }

  /** BR-GOAL-01: productive seconds per local date are kept in daily_stats. */
  async sumProductiveSeconds(userId: string, startDate: string, endDate: string): Promise<number> {
    const [row] = await this.db
      .select({
        productive: sql<number>`coalesce(sum(${dailyStats.productiveSeconds}), 0)::int`,
      })
      .from(dailyStats)
      .where(
        and(
          eq(dailyStats.userId, userId),
          gte(dailyStats.localDate, startDate),
          lte(dailyStats.localDate, endDate),
        ),
      );
    return row?.productive ?? 0;
  }

  /** BR-GOAL-04/05: unique achievement per period window; undefined when it exists. */
  async createAchievement(input: {
    userId: string;
    period: GoalPeriod;
    periodStart: string;
    targetMinutes: number;
    achievedAt: Date;
  }): Promise<typeof goalAchievements.$inferSelect | undefined> {
    const [row] = await this.db
      .insert(goalAchievements)
      .values(input)
      .onConflictDoNothing()
      .returning();
    return row;
  }

  async setOnboardingStep(userId: string, step: string | null): Promise<UserRow | undefined> {
    const [row] = await this.db
      .update(users)
      .set({ onboardingStep: step })
      .where(eq(users.id, userId))
      .returning();
    return row;
  }

  async completeOnboarding(userId: string, at: Date): Promise<UserRow | undefined> {
    const [row] = await this.db
      .update(users)
      .set({ onboardingCompletedAt: at, onboardingStep: null })
      .where(eq(users.id, userId))
      .returning();
    return row;
  }

  /** Restart onboarding from step 1 without touching goals, consents or devices. */
  async resetOnboarding(userId: string): Promise<UserRow | undefined> {
    const [row] = await this.db
      .update(users)
      .set({
        onboardingCompletedAt: null,
        onboardingStep: null,
        userCategory: null,
        focusAims: [],
      })
      .where(eq(users.id, userId))
      .returning();
    return row;
  }

  async setConsent(userId: string, type: ConsentType, at: Date, version: string): Promise<void> {
    await this.db
      .update(userPreferences)
      .set(consentColumns(type, at, version))
      .where(eq(userPreferences.userId, userId));
  }

  async clearConsent(userId: string, type: ConsentType): Promise<void> {
    await this.db
      .update(userPreferences)
      .set(consentColumns(type, null, null))
      .where(eq(userPreferences.userId, userId));
  }

  async locale(userId: string): Promise<Locale | undefined> {
    const [row] = await this.db
      .select({ locale: userPreferences.locale })
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId))
      .limit(1);
    return row?.locale;
  }
}

type ConsentColumns = Partial<typeof userPreferences.$inferInsert>;

function consentColumns(
  type: ConsentType,
  at: Date | null,
  version: string | null,
): ConsentColumns {
  switch (type) {
    case 'CAMERA_MONITORING':
      return { monitoringConsentAt: at, monitoringConsentVersion: version };
    case 'SCREEN_MONITORING':
      return { screenConsentAt: at, screenConsentVersion: version };
    case 'BROWSER_ENRICHMENT':
      return { browserEnrichmentConsentAt: at, browserEnrichmentConsentVersion: version };
  }
}
