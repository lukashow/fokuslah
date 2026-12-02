import type { ModuleRef } from '@nestjs/core';
import { describe, expect, it, vi } from 'vitest';
import type { ApiEnv } from '../../config/env';
import {
  ScreenLossRecovery,
  type ScreenLossRecords,
  type SavedScreenLoss,
} from './screen-loss-recovery';

const t0 = new Date('2026-05-01T12:00:00Z');
const ticket = {
  id: 'receipt-1',
  userId: 'owner-1',
  connectionId: 'host-socket-1',
  sessionId: 'session-1',
  at: t0,
};
function records(): ScreenLossRecords {
  const rows = new Map<string, SavedScreenLoss>();
  return {
    save: async (loss) => {
      const existing = rows.get(loss.id) ?? loss;
      rows.set(loss.id, existing);
      return existing;
    },
    pending: async (owner) => [...rows.values()].some((r) => r.userId === owner),
    forOwner: async (owner) => [...rows.values()].filter((r) => r.userId === owner),
    next: async (limit) => [...rows.values()].slice(0, limit),
    done: async (loss) => {
      rows.delete(loss.id);
    },
  };
}
const make = (data: ScreenLossRecords, pauseForExtensionLoss: () => Promise<void>) =>
  new ScreenLossRecovery(
    data,
    { get: () => ({ pauseForExtensionLoss }) } as unknown as ModuleRef,
    { WORKERS_ENABLED: false } as ApiEnv,
  );

describe('AC-SCR-11 confirmed-loss recovery', () => {
  it('retains a failed pause, recovers on another replica at the original server time, and clears the gate', async () => {
    const data = records(),
      broken = make(data, vi.fn().mockRejectedValue(new Error('DB busy')));
    await expect(broken.record(ticket)).rejects.toThrow('DB busy');
    expect(await broken.pending(ticket.userId)).toBe(true);
    expect(await broken.pending('another-owner')).toBe(false);
    const success = vi.fn().mockResolvedValue(undefined),
      next = make(data, success);
    await next.applyPending();
    expect(success).toHaveBeenCalledWith(ticket, t0);
    await next.applyPending();
    expect(success).toHaveBeenCalledTimes(1);
    expect(await next.pending(ticket.userId)).toBe(false);
  });
});
