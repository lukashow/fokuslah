import { aiUsage, userPreferences, type Database } from '@fokuslah/db';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import { AppException } from '../../common/errors/app.exception';
import { DB } from '../database/database.module';

export type QuotaTx = Parameters<Parameters<Database['transaction']>[0]>[0];

export interface MeteredResult<T> {
  /** Only metadata may be inserted here. A failed/obsolete verdict rolls back its quota charge. */
  commit?: (tx: QuotaTx) => Promise<void>;
  value: T;
  inputTokens: number;
  outputTokens: number;
}

const bucket = (userId: string, localDate: string) =>
  and(
    eq(aiUsage.userId, userId),
    eq(aiUsage.localDate, localDate),
    eq(aiUsage.feature, 'SCREEN_CHECK'),
  );

@Injectable()
export class QuotaRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  async localDate(userId: string, now: Date): Promise<string> {
    // Use the owner's stored IANA zone, never a date/zone supplied in an AI request.
    const [row] = await this.db
      .select({
        day: sql<string>`to_char(timezone(${userPreferences.timezone}, ${now.toISOString()}::timestamptz), 'YYYY-MM-DD')`,
      })
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId));
    if (!row) throw new AppException('NOT_FOUND');
    return row.day;
  }

  async used(userId: string, day: string): Promise<number> {
    const [row] = await this.db
      .select({ count: aiUsage.count })
      .from(aiUsage)
      .where(bucket(userId, day));
    return row?.count ?? 0;
  }

  /** The upsert and row lock also work for a first-ever call. Hold this one DB connection
   * through one bounded provider attempt (including any schema retry): Redis loss or a
   * process dying mid-call must never create a second last slot or leave a charged failure.
   * Independent owners/dates have separate locks. No SDK response data enters SQL.
   */
  run<T>(
    userId: string,
    day: string,
    limit: number,
    timeoutMs: number,
    call: () => Promise<MeteredResult<T>>,
    finishedAt: () => Date,
    assertLive: () => void,
  ) {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('lock_timeout', ${String(timeoutMs)}, true),
        set_config('idle_in_transaction_session_timeout', ${String(timeoutMs * 2)}, true)`);
      await tx
        .insert(aiUsage)
        .values({ userId, localDate: day, feature: 'SCREEN_CHECK' })
        .onConflictDoNothing({
          target: [aiUsage.userId, aiUsage.localDate, aiUsage.feature],
        });
      const [row] = await tx
        .select({ count: aiUsage.count })
        .from(aiUsage)
        .where(bucket(userId, day))
        .for('update');
      assertLive(); // An earlier request may have held the lock while this share was revoked.
      if (!row) throw new AppException('INTERNAL_ERROR');
      if (row.count >= limit) throw new AppException('AI_QUOTA_EXCEEDED');
      const result = await call();
      assertLive();
      if (
        ![result.inputTokens, result.outputTokens].every((n) => Number.isSafeInteger(n) && n >= 0)
      )
        throw new AppException('AI_INVALID_OUTPUT');
      await result.commit?.(tx);
      assertLive();
      const [updated] = await tx
        .update(aiUsage)
        .set({
          count: sql`${aiUsage.count} + 1`,
          inputTokens: sql`${aiUsage.inputTokens} + ${result.inputTokens}`,
          outputTokens: sql`${aiUsage.outputTokens} + ${result.outputTokens}`,
          updatedAt: finishedAt(),
        })
        .where(bucket(userId, day))
        .returning({ used: aiUsage.count });
      assertLive(); // Roll back if cancellation raced the write before commit.
      if (!updated) throw new AppException('INTERNAL_ERROR');
      return { value: result.value, quota: { used: updated.used, limit } };
    });
  }
}
