import { describe, expect, it, vi } from 'vitest';
import type { ScreenShare } from './capture';
import { ScreenLease } from './screen-lease';
import { browserBinding, canPick, sharePrivacy, type ScreenBinding } from './browser-binding';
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
  it('stopping a superseded stream cannot release its replacement', () => {
    const lease = new ScreenLease(),
      one = sample(),
      two = sample();
    lease.attach('a', null, one);
    lease.attach('a', null, two);
    lease.endShare(one);
    expect(lease.for('a', null)).toBe(two);
  });
  it('without the M7 binding source no picker is authorized, even with consent', () => {
    const current = browserBinding.read({ owner: 'a', connection: 'here' });
    expect(canPick(current, true)).toBe(false);
    expect(canPick({ ...current, readiness: 'READY' }, false)).toBe(false);
  });
  it('a ready installation cannot transfer share A eligibility to share B, even for the same owner and tab', () => {
    const lease = new ScreenLease(),
      a = sample(),
      b = sample();
    lease.attach('owner', 'session', a);
    const tokenA = lease.shareToken('owner', 'session', a);
    const ready: ScreenBinding = {
      readiness: 'READY',
      privacy: 'ELIGIBLE',
      generation: 1,
      ...(tokenA ? { matchedShareToken: tokenA } : {}),
    };
    expect(sharePrivacy(ready, tokenA)).toBe('ELIGIBLE');
    lease.attach('owner', 'session', b);
    expect(sharePrivacy(ready, lease.shareToken('owner', 'session', b))).toBe('UNKNOWN');
    expect(sharePrivacy(ready, lease.shareToken('owner', 'session', a))).toBe('UNKNOWN');
    expect(canPick(ready, true)).toBe(true);
  });
});
