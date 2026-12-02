import type { EnforcementState } from '@fokuslah/schemas';
import { isWebNavigationBlocked, normalizeRegistrableDomain } from '@fokuslah/shared';

/** A web-accessible page is NOT evidence of a redirect. Require an independent, recent
 * browser navigation on that tab. Missing evidence (including worker suspension) fails closed. */
export class RedirectEvidence {
  private readonly attempts = new Map<number, { target: string; until: number }>();
  constructor(
    private readonly page: string,
    private readonly hosts: string[],
    private readonly now: () => number,
    private readonly canDisclose?: (tabId: number, exactUrl: string) => boolean,
  ) {}
  clear() {
    this.attempts.clear();
  }
  forget(tabId: number) {
    this.attempts.delete(tabId);
  }
  observe(
    tabId: number,
    raw: string | undefined,
    incognito: boolean | undefined,
    state: EnforcementState | null,
  ) {
    if (incognito !== false || !state) {
      this.forget(tabId);
      return;
    }
    if (!raw) return;
    let url: URL;
    try {
      url = new URL(raw);
    } catch {
      this.forget(tabId);
      return;
    }
    // Preserve the preceding pending navigation only across our packaged destination.
    if (url.href.split(/[?#]/, 1)[0] === this.page) return;
    this.forget(tabId);
    const now = this.now();
    if (!isWebNavigationBlocked(state, new Date(now), url, true, this.hosts)) return;
    // A server blocking rule is not permission to disclose this page (e.g. an excluded sign-in
    // route or a user-private page on the same service). Unknown includes a missing authority.
    // Never keep the raw URL; M7-04 will supply the privileged current-document eligibility.
    if (!this.canDisclose?.(tabId, raw)) return;
    // Strip the path immediately; credentials/local hosts/IPs never produce an identity.
    if (url.username || url.password) return;
    const target = normalizeRegistrableDomain(url.hostname);
    if (!target) return;
    // Never accumulate a navigation history. Only one short-lived attempt per tab.
    for (const [id, item] of this.attempts) if (item.until <= now) this.forget(id);
    if (this.attempts.size < 128) this.attempts.set(tabId, { target, until: now + 3_000 });
  }
  consume(
    tabId: number,
    named: string | null,
    isCurrentRedirect: boolean,
    incognito: boolean | undefined,
  ) {
    const item = this.attempts.get(tabId);
    this.forget(tabId);
    return incognito === false &&
      isCurrentRedirect &&
      item &&
      item.until > this.now() &&
      (!named || named === item.target)
      ? item.target
      : null;
  }
}
