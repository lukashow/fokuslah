import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { authSessions, devices, type Database } from '@fokuslah/db';
import { DB } from '../../infrastructure/database/database.module';
import type { AckPrincipal } from '../../infrastructure/realtime/enforcement-ack.handler';

@Injectable()
export class EnforcementAckRepository {
  constructor(@Inject(DB) private readonly db: Database) {}
  async findBoundBrowser(user: AckPrincipal, id: string, now: Date) {
    const [owned] = await this.db
      .select({ id: devices.id })
      .from(devices)
      .innerJoin(
        authSessions,
        and(eq(authSessions.id, devices.authSessionId), eq(authSessions.userId, user.id)),
      )
      .where(
        and(
          eq(devices.userId, user.id),
          eq(devices.id, id),
          eq(devices.authSessionId, user.authSessionId),
          eq(devices.type, 'BROWSER_EXTENSION'),
          isNull(devices.revokedAt),
          isNull(authSessions.revokedAt),
          eq(authSessions.clientType, 'EXTENSION'),
          gt(authSessions.expiresAt, now),
        ),
      );
    return owned;
  }
}
