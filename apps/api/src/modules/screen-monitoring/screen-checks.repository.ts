import { Injectable, Inject } from '@nestjs/common';
import { and, asc, desc, eq, isNull, sql } from 'drizzle-orm';
import {
  distractionTargets,
  focusSessionTasks,
  focusSessions,
  screenChecks,
  userPreferences,
  type Database,
} from '@fokuslah/db';
import { CONSENT_VERSION } from '@fokuslah/shared';
import { AppException } from '../../common/errors/app.exception';
import { API_ENV, type ApiEnv } from '../../config/env';
import { screenEvidenceSigner } from './screen-evidence-revision';
import { DB } from '../../infrastructure/database/database.module';
import type { QuotaTx } from '../../infrastructure/ai/quota.repository';

const verdict = {
  id: screenChecks.id,
  sessionId: screenChecks.sessionId,
  checkedAt: screenChecks.checkedAt,
  relevance: screenChecks.relevance,
  category: screenChecks.category,
  confidence: screenChecks.confidence,
  reasonCode: screenChecks.reasonCode,
  latencyMs: screenChecks.latencyMs,
  provider: screenChecks.provider,
  model: screenChecks.model,
};

@Injectable()
export class ScreenChecksRepository {
  private readonly signEvidence: ReturnType<typeof screenEvidenceSigner>;
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(API_ENV) env: ApiEnv,
  ) {
    this.signEvidence = screenEvidenceSigner(env.JWT_ACCESS_SECRET);
  }

  async snapshot(
    userId: string,
    sessionId: string,
    connectionId: string | undefined,
    tx?: QuotaTx,
  ) {
    const cx = tx ?? this.db;
    const q = cx
      .select({
        screen: focusSessions.monitoringConfig,
        state: focusSessions.runState,
        phase: focusSessions.currentPhase,
        status: focusSessions.status,
        host: focusSessions.hostConnectionId,
        intendedActivity: focusSessions.intendedActivity,
        category: focusSessions.category,
        currentTaskId: focusSessions.currentTaskId,
        phaseAt: focusSessions.phaseStartedAt,
        runningSince: focusSessions.runStateChangedAt,
        startedAt: focusSessions.startedAt,
        consentAt: userPreferences.screenConsentAt,
        version: userPreferences.screenConsentVersion,
        enrichmentAt: userPreferences.browserEnrichmentConsentAt,
        enrichmentVersion: userPreferences.browserEnrichmentConsentVersion,
        preferenceRevision: sql<string>`${userPreferences}.xmin::text`,
      })
      .from(focusSessions)
      .innerJoin(userPreferences, eq(userPreferences.userId, focusSessions.userId))
      .where(and(eq(focusSessions.id, sessionId), eq(focusSessions.userId, userId)));
    const [s] = await (tx ? q.for('share') : q);
    if (!s) throw new AppException('SESSION_NOT_FOUND');
    if (!connectionId || s.host !== connectionId) throw new AppException('SESSION_NOT_HOST');
    // Staging gate: no verified offline text projections yet. Never trust upload metadata here.
    if (s.screen.browserOnlyConsentVersion) throw new AppException('FORBIDDEN');
    if (!s.consentAt || s.version !== CONSENT_VERSION || !s.screen.components.includes('SCREEN'))
      throw new AppException('MONITORING_CONSENT_REQUIRED');
    if (
      s.status !== 'ACTIVE' ||
      (s.state !== 'RUNNING' && s.state !== 'AUTO_PAUSED') ||
      s.phase !== 'FOCUS'
    )
      throw new AppException('SESSION_NOT_IN_FOCUS');
    const [selected, targets, latest] = await Promise.all([
      cx
        .select({
          rowId: focusSessionTasks.id,
          id: focusSessionTasks.taskId,
          title: focusSessionTasks.taskTitleSnapshot,
        })
        .from(focusSessionTasks)
        .innerJoin(focusSessions, eq(focusSessions.id, focusSessionTasks.sessionId))
        .where(
          and(
            eq(focusSessions.userId, userId),
            eq(focusSessions.id, sessionId),
            isNull(focusSessionTasks.removedAt),
          ),
        )
        .orderBy(asc(focusSessionTasks.addedAt), asc(focusSessionTasks.id)),
      cx
        .select({
          id: distractionTargets.id,
          updatedAt: distractionTargets.updatedAt,
          version: sql<string>`xmin::text`,
          type: distractionTargets.type,
          value: distractionTargets.value,
          category: distractionTargets.category,
        })
        .from(distractionTargets)
        .where(eq(distractionTargets.userId, userId))
        .orderBy(asc(distractionTargets.id)),
      cx
        .select({ at: screenChecks.checkedAt })
        .from(screenChecks)
        .where(and(eq(screenChecks.userId, userId), eq(screenChecks.sessionId, sessionId)))
        .orderBy(desc(screenChecks.checkedAt))
        .limit(1),
    ]);
    const revision = this.signEvidence([
      userId,
      sessionId,
      s.host,
      s.consentAt,
      s.version,
      s.screen,
      s.category,
      s.currentTaskId,
      s.intendedActivity,
      selected,
      targets,
    ]);
    return {
      revision,
      enrichmentGrant:
        s.enrichmentAt && s.enrichmentVersion === CONSENT_VERSION ? s.preferenceRevision : null,
      since: Math.max(+s.phaseAt, +s.runningSince, +s.consentAt),
      startedAt: s.startedAt,
      latest: latest[0]?.at,
      context: {
        intendedActivity: s.intendedActivity ?? '',
        category: s.category,
        tasks: selected.map((t) => ({
          title: t.title,
          current: t.id !== null && t.id === s.currentTaskId,
        })),
        targets: targets.map(({ type, value, category }) => ({ type, value, category })),
      },
    };
  }

  async history(userId: string, sessionId: string) {
    const [row] = await this.db
      .select({ id: focusSessions.id })
      .from(focusSessions)
      .where(and(eq(focusSessions.userId, userId), eq(focusSessions.id, sessionId)));
    if (!row) throw new AppException('SESSION_NOT_FOUND');
    return this.db
      .select(verdict)
      .from(screenChecks)
      .where(and(eq(screenChecks.userId, userId), eq(screenChecks.sessionId, sessionId)))
      .orderBy(asc(screenChecks.checkedAt), asc(screenChecks.id));
  }

  async save(tx: QuotaTx, row: typeof screenChecks.$inferInsert) {
    await tx.insert(screenChecks).values(row);
  }

  async resetsAt(userId: string, at: Date) {
    const [row] = await this.db
      .select({
        at: sql<string>`((date_trunc('day', timezone(${userPreferences.timezone}, ${at.toISOString()}::timestamptz)) + interval '1 day') at time zone ${userPreferences.timezone})`,
      })
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId));
    if (!row) throw new AppException('NOT_FOUND');
    return new Date(row.at);
  }
}
