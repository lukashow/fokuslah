import { expect, it, vi } from 'vitest';
import { createAccountNudgeAccess } from '../src/shared/nudge/account-access';

it('starts denied and revokes visible nudges before any reread, even if stale success arrives later', async () => {
  let complete: (value: boolean) => void = () => {};
  const read = vi
    .fn()
    .mockResolvedValueOnce(true)
    .mockImplementationOnce(
      () =>
        new Promise<boolean>((resolve) => {
          complete = resolve;
        }),
    )
    .mockResolvedValueOnce(false);
  const withdraw = vi.fn();
  const access = createAccountNudgeAccess(() => 'owner', read, withdraw);
  expect(access.allowed()).toBe(false);
  await access.refresh();
  expect(access.allowed()).toBe(true);
  const old = access.refresh();
  access.invalidate();
  expect(withdraw).toHaveBeenCalledOnce();
  expect(access.allowed()).toBe(false);
  await access.refresh();
  complete(true);
  expect(await old).toBe(false);
  expect(access.allowed()).toBe(false);
});

it('never uses preferences of a disconnected or replaced owner and fails closed on HTTP failure', async () => {
  let identity: string | null = 'A';
  const read = vi.fn().mockResolvedValue(true),
    withdraw = vi.fn();
  const access = createAccountNudgeAccess(() => identity, read, withdraw);
  const previous = access.refresh();
  identity = 'B';
  expect(await previous).toBe(false);
  expect(access.allowed()).toBe(false);
  await access.refresh();
  expect(access.allowed()).toBe(true);
  read.mockRejectedValueOnce(new Error('offline'));
  await access.refresh();
  expect(access.allowed()).toBe(false);
  identity = null;
  expect(await access.refresh()).toBe(false);
  expect(read).toHaveBeenCalledTimes(3);
});
