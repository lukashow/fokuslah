import { describe, expect, it, vi } from 'vitest';
import type { ScreenShare } from './capture';
import { ScreenLease } from './screen-lease';
function sample(): ScreenShare {
  return { surface: 'monitor', isLive: () => true, capture: vi.fn(), stop: vi.fn() };
}
describe('SCREEN host handoff', () => {
  it('transfers a transient share to exactly one owner/session; release is idempotent', () => {
    const lease = new ScreenLease(),
      share = sample();
    lease.attach('a', null, share);
    expect(lease.for('b', null)).toBeNull();
    lease.transfer('a', 's');
    lease.drop('a', null);
    expect(lease.for('a', 's')).toBe(share);
    expect(lease.for('a', 'other')).toBeNull();
    lease.clear();
    lease.clear();
    expect(share.stop).toHaveBeenCalledTimes(1);
  });
  it('pauses only the live owner/session and keeps the track across remount and repick', () => {
    const lease = new ScreenLease(),
      share = sample();
    lease.attach('a', 's', share);
    lease.toggleChecks('b', 's');
    expect(lease.checksPaused('b', 's')).toBe(false);
    lease.toggleChecks('a', 's');
    expect(lease.for('a', 's')).toBe(share);
    expect(share.stop).not.toHaveBeenCalled();
    lease.attach('a', 's', sample());
    expect(lease.checksPaused('a', 's')).toBe(true);
    expect(lease.checksPaused('a', 'other')).toBe(false);
    lease.toggleChecks('a', 's');
    expect(lease.checksPaused('a', 's')).toBe(false);
  });
  it('keeps the track through a route remount and drops it only after the grace', () => {
    vi.useFakeTimers();
    try {
      const lease = new ScreenLease(),
        share = sample();
      lease.attach('a', 's', share);
      lease.scheduleDrop('a', 's');
      vi.advanceTimersByTime(999);
      expect(lease.for('a', 's')).toBe(share);
      lease.cancelDrop('a', 's');
      vi.runAllTimers();
      expect(lease.for('a', 's')).toBe(share);
      lease.scheduleDrop('a', 's');
      vi.advanceTimersByTime(1000);
      expect(share.stop).toHaveBeenCalledTimes(1);
      expect(lease.for('a', 's')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
  it('stopping a superseded stream cannot release its replacement', () => {
    const lease = new ScreenLease(),
      one = sample(),
      two = sample();
    lease.attach('a', null, one);
    lease.attach('a', null, two);
    lease.endShare(one);
    expect(lease.for('a', null)).toBe(two);
  });
});
