import type Redis from 'ioredis';
import { expect, it, vi } from 'vitest';
import {
  bindMailboxRequest,
  promoteMailboxRequest,
  redeemMailboxRequest,
} from '../mailbox-continuation';

const proof = {
  userId: '0d57ffb2-e930-4fc5-a70f-a924a9affaa4',
  uid: 'original-uid',
  email: 'owner@example.test',
  method: 'github.com',
  subject: '12345',
  authenticatedAt: 1796590000,
} as const;
const hash = 'example-hash';
const ownerBrowser = 'original-browser';
const otherBrowser = 'other-browser';

it('requires confirmation in the initiating browser and redeems once', async () => {
  const values = new Map<string, string>();
  const set = vi.fn(async (key: string, value: string) => {
    values.set(key, value);
    return 'OK';
  });
  const redis = {
    set,
    getdel: async (key: string) => {
      const value = values.get(key);
      values.delete(key);
      return value ?? null;
    },
  } as unknown as Pick<Redis, 'set' | 'getdel'>;
  await bindMailboxRequest(redis, hash, ownerBrowser);
  await expect(redeemMailboxRequest(redis, hash, ownerBrowser)).resolves.toBeUndefined();
  await promoteMailboxRequest(redis, hash, otherBrowser, proof);
  await expect(redeemMailboxRequest(redis, hash, otherBrowser)).resolves.toBeUndefined();
  await expect(redeemMailboxRequest(redis, hash, ownerBrowser)).resolves.toBeUndefined();
  await promoteMailboxRequest(redis, hash, ownerBrowser, proof);
  expect(set.mock.calls.at(-1)?.slice(2)).toEqual(['EX', 60]);
  await expect(redeemMailboxRequest(redis, hash, otherBrowser)).resolves.toBeUndefined();
  const results = await Promise.all([
    redeemMailboxRequest(redis, hash, ownerBrowser),
    redeemMailboxRequest(redis, hash, ownerBrowser),
  ]);
  expect(results.filter(Boolean)).toEqual([proof]);
  await promoteMailboxRequest(redis, hash, ownerBrowser, proof);
  await expect(redeemMailboxRequest(redis, hash, ownerBrowser)).resolves.toBeUndefined();
});
