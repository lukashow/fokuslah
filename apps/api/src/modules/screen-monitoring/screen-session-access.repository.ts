import { Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray, isNotNull } from 'drizzle-orm';
import { focusSessions, userPreferences, type Database } from '@fokuslah/db';
import { CONSENT_VERSION } from '@fokuslah/shared';
import { DB } from '../../infrastructure/database/database.module';

/** Session part of tab-signal authorization; installation, eligibility and socket
 * binding are separate checks. Never select browser history or infer a host from
 * owner alone. Re-read at delivery, not just when the installation pairs.
 */
@Injectable()
export class ScreenSessionAccessRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  /** A running break or pause still belongs to the same bound installation.
   * This is not authorization to emit tab evidence.
   */
  async activeScreen(
    userId: string,
  ): Promise<{ sessionId: string; host: string | null; browserOnly: boolean } | null> {
    const [row] = await this.db
      .select({
        id: focusSessions.id,
        host: focusSessions.hostConnectionId,
        config: focusSessions.monitoringConfig,
      })
      .from(focusSessions)
      .where(and(eq(focusSessions.userId, userId), eq(focusSessions.status, 'ACTIVE')));
    return row?.config.components.includes('SCREEN')
      ? { sessionId: row.id, host: row.host, browserOnly: !!row.config.browserOnlyConsentVersion }
      : null;
  }

  async ended(userId: string, sessionId: string) {
    const [row] = await this.db
      .select({ id: focusSessions.id })
      .from(focusSessions)
      .where(
        and(
          eq(focusSessions.userId, userId),
          eq(focusSessions.id, sessionId),
          inArray(focusSessions.status, ['ABORTED', 'COMPLETED']),
        ),
      );
    return Boolean(row);
  }

  async enrichmentAllowed(userId: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: userPreferences.userId })
      .from(userPreferences)
      .where(
        and(
          eq(userPreferences.userId, userId),
          isNotNull(userPreferences.screenConsentAt),
          eq(userPreferences.screenConsentVersion, CONSENT_VERSION),
          isNotNull(userPreferences.browserEnrichmentConsentAt),
          eq(userPreferences.browserEnrichmentConsentVersion, CONSENT_VERSION),
        ),
      );
    return Boolean(row);
  }

  async observe(userId: string, hostConnectionId: string): Promise<{ sessionId: string } | null> {
    const [row] = await this.db
      .select({ id: focusSessions.id, config: focusSessions.monitoringConfig })
      .from(focusSessions)
      .innerJoin(userPreferences, eq(userPreferences.userId, focusSessions.userId))
      .where(
        and(
          eq(focusSessions.userId, userId),
          eq(focusSessions.hostConnectionId, hostConnectionId),
          eq(focusSessions.status, 'ACTIVE'),
          eq(focusSessions.currentPhase, 'FOCUS'),
          inArray(focusSessions.runState, ['RUNNING', 'AUTO_PAUSED']),
          isNotNull(userPreferences.screenConsentAt),
          eq(userPreferences.screenConsentVersion, CONSENT_VERSION),
        ),
      );
    return row?.config.components.includes('SCREEN') ? { sessionId: row.id } : null;
  }
}
