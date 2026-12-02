import { Inject, Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { focusSessions, type Database } from '@fokuslah/db';
import { DB } from '../../infrastructure/database/database.module';

export const NOTIFICATION_FOCUS_STATE = Symbol('NOTIFICATION_FOCUS_STATE');

/** Whether the user is inside a focus interval (BR-PRD-01), i.e. DND applies (NR-03). */
export interface NotificationFocusState {
  isInFocusInterval(userId: string): Promise<boolean>;
}

/** NR-03: a running FOCUS phase means normal push waits for the next break/pause/end. */
@Injectable()
export class DatabaseFocusState implements NotificationFocusState {
  constructor(@Inject(DB) private readonly db: Database) {}

  async isInFocusInterval(userId: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: focusSessions.id })
      .from(focusSessions)
      .where(
        and(
          eq(focusSessions.userId, userId),
          eq(focusSessions.status, 'ACTIVE'),
          eq(focusSessions.currentPhase, 'FOCUS'),
          eq(focusSessions.runState, 'RUNNING'),
        ),
      )
      .limit(1);
    return Boolean(row);
  }
}
