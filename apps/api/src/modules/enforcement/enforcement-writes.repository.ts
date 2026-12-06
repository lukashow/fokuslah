import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, inArray } from 'drizzle-orm';
import {
  androidAppRules,
  enforcementSettings,
  focusSessions,
  presets,
  productivityGoals,
  users,
  webAllowlistEntries,
  type Database,
} from '@fokuslah/db';
import type { ReplaceAndroidAppRuleItem, UpdateEnforcementSettingsInput } from '@fokuslah/schemas';
import { AppException } from '../../common/errors/app.exception';
import { DB } from '../../infrastructure/database/database.module';

export type EnforcementTx = Parameters<Parameters<Database['transaction']>[0]>[0];
const browserSettings = {
  focusModeEnabled: enforcementSettings.focusModeEnabled,
  dailyAccountabilityEnabled: enforcementSettings.dailyAccountabilityEnabled,
  webStrategy: enforcementSettings.webStrategy,
};
const fullSettings = {
  ...browserSettings,
  androidFocusEnabled: enforcementSettings.androidFocusEnabled,
  androidDailyEnabled: enforcementSettings.androidDailyEnabled,
  suppressNotifications: enforcementSettings.suppressNotifications,
  notificationSuppressionMode: enforcementSettings.notificationSuppressionMode,
};
const allowlistFields = {
  id: webAllowlistEntries.id,
  domain: webAllowlistEntries.domain,
  presetId: webAllowlistEntries.presetId,
  createdAt: webAllowlistEntries.createdAt,
  updatedAt: webAllowlistEntries.updatedAt,
};
const androidRuleFields = {
  id: androidAppRules.id,
  packageName: androidAppRules.packageName,
  label: androidAppRules.label,
  blockDuringFocus: androidAppRules.blockDuringFocus,
  blockBeforeDailyGoal: androidAppRules.blockBeforeDailyGoal,
  presetId: androidAppRules.presetId,
  createdAt: androidAppRules.createdAt,
  updatedAt: androidAppRules.updatedAt,
};

@Injectable()
export class EnforcementWritesRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  // This row exists before any settings, allowlist or override. Serialize even the first write.
  withOwner<T>(userId: string, work: (tx: EnforcementTx) => Promise<T>) {
    return this.db.transaction(async (tx) => {
      const [owner] = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, userId))
        .for('no key update');
      if (!owner) throw new AppException('NOT_FOUND');
      return work(tx);
    });
  }

  async settings(userId: string, includeAndroid = false) {
    const [row] = await this.db
      .select(includeAndroid ? fullSettings : browserSettings)
      .from(enforcementSettings)
      .where(eq(enforcementSettings.userId, userId));
    return row;
  }

  async patch(
    tx: EnforcementTx,
    userId: string,
    input: UpdateEnforcementSettingsInput,
    now: Date,
    includeAndroid = false,
  ) {
    if (input.dailyAccountabilityEnabled || input.androidDailyEnabled) {
      // Goal removal deletes the goal and disables accountability in the same transaction.
      // Locking the row prevents the check and upsert from racing a removal.
      const [goal] = await tx
        .select({ id: productivityGoals.id })
        .from(productivityGoals)
        .where(and(eq(productivityGoals.userId, userId), eq(productivityGoals.period, 'DAILY')))
        .for('share');
      if (!goal) throw new AppException('ENFORCEMENT_DAILY_GOAL_REQUIRED');
    }
    const [row] = await tx
      .insert(enforcementSettings)
      .values({ userId, ...input, createdAt: now, updatedAt: now })
      .onConflictDoUpdate({ target: enforcementSettings.userId, set: { ...input, updatedAt: now } })
      .returning(includeAndroid ? fullSettings : browserSettings);
    if (!row) throw new AppException('INTERNAL_ERROR');
    return row;
  }

  listAndroidRules(userId: string, cx: Database | EnforcementTx = this.db) {
    return cx
      .select(androidRuleFields)
      .from(androidAppRules)
      .where(eq(androidAppRules.userId, userId))
      .orderBy(asc(androidAppRules.packageName));
  }

  async replaceAndroidRules(
    tx: EnforcementTx,
    userId: string,
    rules: readonly ReplaceAndroidAppRuleItem[],
    now: Date,
  ) {
    const presetIds = [
      ...new Set(rules.map((rule) => rule.presetId).filter((id): id is string => Boolean(id))),
    ];
    if (presetIds.length > 0) {
      const found = await tx
        .select({ id: presets.id })
        .from(presets)
        .where(inArray(presets.id, presetIds))
        .for('share');
      if (found.length !== presetIds.length) throw new AppException('PRESET_NOT_FOUND');
    }
    await tx.delete(androidAppRules).where(eq(androidAppRules.userId, userId));
    if (rules.length === 0) return [];
    const inserted = await tx
      .insert(androidAppRules)
      .values(
        rules.map((rule) => ({
          userId,
          packageName: rule.packageName,
          label: rule.label,
          blockDuringFocus: rule.blockDuringFocus,
          blockBeforeDailyGoal: rule.blockBeforeDailyGoal,
          presetId: rule.presetId ?? null,
          createdAt: now,
          updatedAt: now,
        })),
      )
      .returning(androidRuleFields);
    return inserted.sort((a, b) => a.packageName.localeCompare(b.packageName));
  }

  list(userId: string, cx: Database | EnforcementTx = this.db) {
    return cx
      .select(allowlistFields)
      .from(webAllowlistEntries)
      .where(eq(webAllowlistEntries.userId, userId))
      .orderBy(asc(webAllowlistEntries.domain));
  }

  insertEntries(
    tx: EnforcementTx,
    userId: string,
    domains: string[],
    presetId: string | null,
    now: Date,
  ) {
    return tx
      .insert(webAllowlistEntries)
      .values(
        domains.map((domain) => ({ userId, domain, presetId, createdAt: now, updatedAt: now })),
      )
      .returning(allowlistFields);
  }

  async preset(tx: EnforcementTx, id: string) {
    const [preset] = await tx
      .select({ id: presets.id, items: presets.items })
      .from(presets)
      .where(
        and(eq(presets.id, id), eq(presets.kind, 'ALLOWLIST_SITES'), eq(presets.isActive, true)),
      )
      .for('share');
    return preset;
  }

  async remove(tx: EnforcementTx, userId: string, id: string) {
    const [row] = await tx
      .delete(webAllowlistEntries)
      .where(and(eq(webAllowlistEntries.userId, userId), eq(webAllowlistEntries.id, id)))
      .returning({ id: webAllowlistEntries.id });
    if (!row) throw new AppException('NOT_FOUND');
  }

  async activeSession(tx: EnforcementTx, userId: string) {
    const [session] = await tx
      .select({
        id: focusSessions.id,
        phase: focusSessions.currentPhase,
        runState: focusSessions.runState,
        pauseReason: focusSessions.pauseReason,
        startedAt: focusSessions.startedAt,
      })
      .from(focusSessions)
      .where(and(eq(focusSessions.userId, userId), eq(focusSessions.status, 'ACTIVE')))
      .for('update');
    return session ?? null;
  }
}
