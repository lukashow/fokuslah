import type { ScreenShare } from './capture';

/** Give a route remount time to cancel the pending drop before releasing the track. */
const DROP_GRACE_MS = 1000;

/** One RAM-only share per focus layout. Navigation can transfer a setup share only to the session it started. */
export class ScreenLease {
  private entry?: { owner: string; session: string | null; share: ScreenShare; token: string };
  private cadence?: { owner: string; session: string; dispatch: { at: number } };
  private paused?: { owner: string; session: string };
  private pendingDrop?: {
    owner: string;
    session: string | null;
    timer: ReturnType<typeof setTimeout>;
  };
  checksPaused(owner: string, session: string) {
    return this.paused?.owner === owner && this.paused.session === session;
  }
  toggleChecks(owner: string, session: string) {
    if (!this.for(owner, session)) return;
    this.paused = this.checksPaused(owner, session) ? undefined : { owner, session };
    this.notify();
  }
  hasLiveShare(owner: string | undefined) {
    return !!owner && this.entry?.owner === owner && this.entry.share.isLive();
  }
  dispatchGuard(owner: string, session: string) {
    if (this.cadence?.owner !== owner || this.cadence?.session !== session)
      this.cadence = { owner, session, dispatch: { at: -Infinity } };
    return this.cadence.dispatch;
  }
  shareToken(owner: string, session: string | null, share: ScreenShare | null) {
    return share && share === this.for(owner, session) ? this.entry?.token : undefined;
  }
  private readonly listeners = new Set<() => void>();
  readonly subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  for(owner: string, session: string | null) {
    const e = this.entry;
    return e?.owner === owner && e.session === session && e.share.isLive() ? e.share : null;
  }
  attach(owner: string, session: string | null, share: ScreenShare) {
    this.clear();
    this.entry = { owner, session, share, token: crypto.randomUUID() };
    this.notify();
  }
  transfer(owner: string, session: string) {
    const share = this.for(owner, null);
    if (share && this.entry) {
      this.entry = { ...this.entry, session };
      this.notify();
    }
  }
  cancelDrop(owner: string, session: string | null) {
    if (this.pendingDrop?.owner === owner && this.pendingDrop.session === session) {
      clearTimeout(this.pendingDrop.timer);
      this.pendingDrop = undefined;
    }
  }
  scheduleDrop(owner: string, session: string | null) {
    this.cancelDrop(owner, session);
    const timer = setTimeout(() => {
      if (this.pendingDrop?.timer === timer) this.pendingDrop = undefined;
      this.drop(owner, session);
    }, DROP_GRACE_MS);
    this.pendingDrop = { owner, session, timer };
  }
  drop(owner: string, session: string | null) {
    this.cancelDrop(owner, session);
    if (this.entry?.owner === owner && this.entry.session === session) this.clear();
  }
  endShare(share: ScreenShare) {
    if (this.entry?.share === share) this.clear();
  }
  clear() {
    if (this.pendingDrop) {
      clearTimeout(this.pendingDrop.timer);
      this.pendingDrop = undefined;
    }
    const entry = this.entry;
    if (!entry) return;
    this.entry = undefined;
    entry.share.stop();
    this.notify();
  }
  private notify() {
    for (const fn of this.listeners) fn();
  }
}
