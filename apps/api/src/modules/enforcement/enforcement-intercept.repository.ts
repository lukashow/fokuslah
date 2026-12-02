import { and, eq, gt, lt } from 'drizzle-orm';
import { distractionEvents } from '@fokuslah/db';
import { INTERCEPT_DEDUPE_SECONDS } from '@fokuslah/shared';
import type { EnforcementTx } from './enforcement-writes.repository';

/** Caller holds the owner lock. Match observation time in both directions for late batches;
 * exactly 60 seconds apart is a new attempt. A duplicate id is never reattributed. */
export async function insertBrowserIntercept(
  tx: EnforcementTx,
  userId: string,
  sessionId: string,
  id: string,
  target: string,
  occurredAt: Date,
  now: Date,
) {
  const window = INTERCEPT_DEDUPE_SECONDS * 1000;
  const [duplicate] = await tx
    .select({ id: distractionEvents.id })
    .from(distractionEvents)
    .where(
      and(
        eq(distractionEvents.userId, userId),
        eq(distractionEvents.kind, 'INTERCEPT'),
        eq(distractionEvents.source, 'BLOCKED_SITE'),
        eq(distractionEvents.target, target),
        gt(distractionEvents.startedAt, new Date(+occurredAt - window)),
        lt(distractionEvents.startedAt, new Date(+occurredAt + window)),
      ),
    )
    .limit(1);
  if (duplicate) return false;
  const [row] = await tx
    .insert(distractionEvents)
    .values({
      id,
      userId,
      sessionId,
      kind: 'INTERCEPT',
      source: 'BLOCKED_SITE',
      platform: 'WEB',
      target,
      startedAt: occurredAt,
      endedAt: occurredAt,
      createdAt: now,
    })
    .onConflictDoNothing({ target: distractionEvents.id })
    .returning({ id: distractionEvents.id });
  return Boolean(row);
}
