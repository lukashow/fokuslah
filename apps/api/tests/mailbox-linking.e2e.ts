import { createHash, randomUUID } from 'node:crypto';
import { authMailboxLinkAttempts, auditLogs, createDb, users } from '@fokuslah/db';
import { and, eq } from 'drizzle-orm';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { AuthRepository } from '../src/modules/auth/auth.repository';
import { testTargets } from './fixtures/targets';

describe('CR-0040 mailbox link persistence', () => {
  const { NODE_ENV, DATABASE_URL_TEST, REDIS_URL_TEST } = process.env;
  const targets = testTargets({ NODE_ENV, DATABASE_URL_TEST, REDIS_URL_TEST });
  if (NODE_ENV !== 'test' || process.env.DATABASE_URL !== targets.database)
    throw new Error('Run mailbox integration only with the API e2e harness');
  const connection = createDb(targets.database);
  const db = connection.db;
  const repo = new AuthRepository(db);
  const fixtureIds = new Set<string>();
  const now = () => new Date('2026-12-07T00:00:00Z');
  const expiresAt = new Date('2026-12-07T00:10:00Z');

  async function fixture() {
    const id = randomUUID();
    fixtureIds.add(id);
    const email = id + '@example.test';
    const firebaseUid = 'owner-' + id;
    await db.insert(users).values({
      id,
      email,
      firebaseUid,
      firebaseApprovedMethods: { 'google.com': 'original-' + id },
      displayName: 'Local test account',
      status: 'ACTIVE',
      emailVerifiedAt: now(),
      termsVersion: '2026-11-01',
      termsAcceptedAt: now(),
    });
    return {
      userId: id,
      email,
      firebaseUid,
      method: 'github.com' as const,
      providerSubject: 'github-' + id,
      confirmationHash: createHash('sha256').update(randomUUID()).digest('hex'),
      expiresAt,
    };
  }

  afterEach(async () => {
    for (const id of fixtureIds) {
      await db.delete(auditLogs).where(eq(auditLogs.userId, id));
      await db.delete(users).where(eq(users.id, id));
    }
    fixtureIds.clear();
  });
  afterAll(async () => connection.close());

  it('claims exactly once and only finalizes the exact independently verified provider subject', async () => {
    const input = await fixture();
    expect(await repo.issueMailboxLink(input)).toBe(true);
    const attempts = await Promise.all([
      repo.claimMailboxLink(input.confirmationHash, 'github.com', now),
      repo.claimMailboxLink(input.confirmationHash, 'github.com', now),
    ]);
    const claims = attempts.filter((attempt) => attempt !== undefined);
    expect(claims).toHaveLength(1);
    const [claim] = claims;
    if (!claim) throw new Error('Expected one claim');
    const proof = { uid: input.firebaseUid, method: input.method, subject: input.providerSubject };
    let attachmentCalls = 0;
    const attached = async () => {
      attachmentCalls++;
      return true;
    };
    expect(
      await repo.finalizeMailboxLink(
        claim.id,
        input.userId,
        { ...proof, subject: 'wrong' },
        now,
        attached,
      ),
    ).toBe(false);
    expect(attachmentCalls).toBe(0);
    await expect(
      repo.finalizeMailboxLink(claim.id, input.userId, proof, now, async () => {
        throw new Error('Attachment outcome unknown');
      }),
    ).rejects.toThrow('Attachment outcome unknown');
    expect((await repo.findUserById(input.userId))?.firebaseApprovedMethods).not.toHaveProperty([
      'github.com',
    ]);
    const retry = {
      ...input,
      confirmationHash: createHash('sha256').update(randomUUID()).digest('hex'),
    };
    expect(await repo.issueMailboxLink(retry)).toBe(true);
    const second = await repo.claimMailboxLink(retry.confirmationHash, retry.method, now);
    if (!second) throw new Error('Expected second claim');
    const results = await Promise.all([
      repo.finalizeMailboxLink(claim.id, input.userId, proof, now, attached),
      repo.finalizeMailboxLink(second.id, input.userId, proof, now, attached),
    ]);
    expect(results.sort()).toEqual([false, true]);
    expect(attachmentCalls).toBe(1);
    const owner = await repo.findUserById(input.userId);
    expect(owner?.firebaseApprovedMethods).toMatchObject({ 'github.com': input.providerSubject });
    const records = await db
      .select()
      .from(auditLogs)
      .where(and(eq(auditLogs.userId, input.userId), eq(auditLogs.action, 'AUTH_METHOD_LINKED')));
    expect(records).toHaveLength(1);
  });

  it('does not consume or approve an expired, wrong-method, or stale-mailbox attempt', async () => {
    const input = await fixture();
    expect(await repo.issueMailboxLink(input)).toBe(true);
    expect(await repo.claimMailboxLink(input.confirmationHash, 'password', now)).toBeUndefined();
    expect(
      await repo.claimMailboxLink(input.confirmationHash, input.method, () => expiresAt),
    ).toBeUndefined();
    await db
      .update(users)
      .set({ email: 'changed-' + input.email })
      .where(eq(users.id, input.userId));
    expect(await repo.claimMailboxLink(input.confirmationHash, input.method, now)).toBeUndefined();
    const [attempt] = await db
      .select()
      .from(authMailboxLinkAttempts)
      .where(eq(authMailboxLinkAttempts.confirmationHash, input.confirmationHash));
    expect(attempt?.claimedAt).toBeNull();
  });
});
