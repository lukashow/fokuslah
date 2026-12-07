import { Inject, Injectable } from '@nestjs/common';
import {
  androidAppRules,
  dailyStats,
  devices,
  distractionTargets,
  enforcementOverrides as ov,
  enforcementSettings as settings,
  focusSessionEvents as ev,
  focusSessions,
  presets,
  productivityGoals,
  userPreferences as pref,
  webAllowlistEntries,
  type Database,
} from '@fokuslah/db';
import {
  DEFAULT_ANDROID_ENFORCEMENT_SETTINGS,
  DEFAULT_WEB_ENFORCEMENT_SETTINGS,
  type EnforcementInput,
} from '@fokuslah/shared';
import { and, eq, exists, gt, isNull, lte, notExists, or, sql, type SQLWrapper } from 'drizzle-orm';
import { DB } from '../../infrastructure/database/database.module';
import { AppException } from '../../common/errors/app.exception';

@Injectable()
export class EnforcementStateReader {
  constructor(@Inject(DB) private readonly db: Database) {}

  async configuredOwners(after: string | undefined, limit: number, browserEnabled: boolean) {
    const saved = this.db
      .select({ id: sql<string>`${settings.userId}`.as('owner_id') })
      .from(settings)
      .where(
        and(
          or(
            eq(settings.focusModeEnabled, true),
            eq(settings.dailyAccountabilityEnabled, true),
            eq(settings.androidFocusEnabled, true),
            eq(settings.androidDailyEnabled, true),
          ),
          after ? gt(settings.userId, after) : undefined,
        ),
      );

    // A browser lease can be recovered for a previously signed-in installation
    // even if its owner never saved a policy. Do not sweep other active users.
    const registeredBrowser = (owner: SQLWrapper) =>
      exists(
        this.db
          .select({ id: devices.id })
          .from(devices)
          .where(
            and(
              eq(devices.userId, owner),
              eq(devices.type, 'BROWSER_EXTENSION'),
              isNull(devices.revokedAt),
            ),
          ),
      );
    const browserFocus = this.db
      .select({ id: sql<string>`${focusSessions.userId}`.as('owner_id') })
      .from(focusSessions)
      .where(
        and(
          eq(focusSessions.status, 'ACTIVE'),
          registeredBrowser(focusSessions.userId),
          after ? gt(focusSessions.userId, after) : undefined,
        ),
      );
    const browserDaily = this.db
      .select({ id: sql<string>`${productivityGoals.userId}`.as('owner_id') })
      .from(productivityGoals)
      .where(
        and(
          eq(productivityGoals.period, 'DAILY'),
          registeredBrowser(productivityGoals.userId),
          after ? gt(productivityGoals.userId, after) : undefined,
        ),
      );
    const eligible = browserEnabled ? saved.union(browserFocus).union(browserDaily) : saved;
    const rows = await eligible.orderBy(({ id }) => id).limit(limit);
    return rows.map((row) => row.id);
  }

  /** One consistent owner snapshot, including local-day arithmetic in the user's IANA zone. */
  read(
    userId: string,
    now: Date,
    includeAndroid = false,
  ): Promise<Omit<EnforcementInput, 'version'>> {
    return this.db.transaction(
      async (tx) => {
        const local = sql`timezone(${pref.timezone}, ${now.toISOString()}::timestamptz)`;
        const [day] = await tx
          .select({
            localDate: sql<string>`(${local})::date::text`,
            nextMidnight: sql<string>`(date_trunc('day', ${local}) + interval '1 day') at time zone ${pref.timezone}`,
          })
          .from(pref)
          .where(eq(pref.userId, userId));
        if (!day) throw new AppException('NOT_FOUND');
        const [policy] = await tx
          .select({
            focusModeEnabled: settings.focusModeEnabled,
            webStrategy: settings.webStrategy,
            dailyAccountabilityEnabled: settings.dailyAccountabilityEnabled,
            androidFocusEnabled: settings.androidFocusEnabled,
            androidDailyEnabled: settings.androidDailyEnabled,
            suppressNotifications: settings.suppressNotifications,
            notificationSuppressionMode: settings.notificationSuppressionMode,
          })
          .from(settings)
          .where(eq(settings.userId, userId));
        const [session] = await tx
          .select({
            id: focusSessions.id,
            phase: focusSessions.currentPhase,
            runState: focusSessions.runState,
            pauseReason: focusSessions.pauseReason,
          })
          .from(focusSessions)
          .where(and(eq(focusSessions.userId, userId), eq(focusSessions.status, 'ACTIVE')));
        const [goal] = await tx
          .select({ minutes: productivityGoals.targetMinutes })
          .from(productivityGoals)
          .where(and(eq(productivityGoals.userId, userId), eq(productivityGoals.period, 'DAILY')));
        const [stats] = await tx
          .select({ seconds: dailyStats.productiveSeconds })
          .from(dailyStats)
          .where(and(eq(dailyStats.userId, userId), eq(dailyStats.localDate, day.localDate)));
        const targets = await tx
          .select({
            type: distractionTargets.type,
            value: distractionTargets.value,
            blockInFocusMode: distractionTargets.blockInFocusMode,
            blockUntilDailyGoal: distractionTargets.blockUntilDailyGoal,
          })
          .from(distractionTargets)
          .where(and(eq(distractionTargets.userId, userId), eq(distractionTargets.type, 'DOMAIN')));
        const allowed = await tx
          .select({ domain: webAllowlistEntries.domain })
          .from(webAllowlistEntries)
          .where(eq(webAllowlistEntries.userId, userId));
        // Unlock rows are append-only. A temporary unlock never reappears on a later
        // break/pause after resuming or starting another focus phase of the same session.
        const resumed = tx
          .select({ id: ev.id })
          .from(ev)
          .where(
            and(
              eq(ev.sessionId, ov.focusSessionId),
              sql`(${ev.occurredAt}, ${ev.createdAt}) >= (${ov.startedAt}, ${ov.createdAt})`,
              or(
                eq(ev.type, 'RESUMED'),
                eq(ev.type, 'AUTO_RESUMED'),
                and(eq(ev.type, 'PHASE_STARTED'), sql`${ev.payload}->>'phase' = 'FOCUS'`),
              ),
            ),
          );
        const overrides = await tx
          .select({
            kind: ov.kind,
            startedAt: ov.startedAt,
            endsAt: ov.endsAt,
            focusSessionId: ov.focusSessionId,
          })
          .from(ov)
          .where(
            and(
              eq(ov.userId, userId),
              lte(ov.startedAt, now),
              gt(ov.endsAt, now),
              or(
                eq(ov.kind, 'EMERGENCY_UNLOCK'),
                session ? and(eq(ov.focusSessionId, session.id), notExists(resumed)) : sql`false`,
              ),
            ),
          );
        let android: EnforcementInput['android'];
        if (includeAndroid) {
          const rules = await tx
            .select({
              packageName: androidAppRules.packageName,
              blockDuringFocus: androidAppRules.blockDuringFocus,
              blockBeforeDailyGoal: androidAppRules.blockBeforeDailyGoal,
            })
            .from(androidAppRules)
            .where(eq(androidAppRules.userId, userId));
          const criticalPresets = await tx
            .select({ items: presets.items })
            .from(presets)
            .where(and(eq(presets.kind, 'ANDROID_SYSTEM_CRITICAL'), eq(presets.isActive, true)));
          const systemCritical = criticalPresets.flatMap((row) => row.items);
          android = {
            focusEnabled:
              policy?.androidFocusEnabled ??
              DEFAULT_ANDROID_ENFORCEMENT_SETTINGS.androidFocusEnabled,
            dailyEnabled:
              policy?.androidDailyEnabled ??
              DEFAULT_ANDROID_ENFORCEMENT_SETTINGS.androidDailyEnabled,
            suppressNotifications:
              policy?.suppressNotifications ??
              DEFAULT_ANDROID_ENFORCEMENT_SETTINGS.suppressNotifications,
            notificationSuppressionMode:
              policy?.notificationSuppressionMode ??
              DEFAULT_ANDROID_ENFORCEMENT_SETTINGS.notificationSuppressionMode,
            rules,
            systemCritical,
          };
        }
        return {
          settings: policy
            ? {
                focusModeEnabled: policy.focusModeEnabled,
                webStrategy: policy.webStrategy,
                dailyAccountabilityEnabled: policy.dailyAccountabilityEnabled,
              }
            : DEFAULT_WEB_ENFORCEMENT_SETTINGS,
          session: session ?? null,
          daily: {
            progressMinutes: Math.floor((stats?.seconds ?? 0) / 60),
            targetMinutes: goal?.minutes ?? null,
            nextMidnight: new Date(day.nextMidnight),
          },
          targets,
          allowedDomains: allowed.map((row) => row.domain),
          overrides,
          ...(android ? { android } : {}),
        };
      },
      { isolationLevel: 'repeatable read', accessMode: 'read only' },
    );
  }
}
