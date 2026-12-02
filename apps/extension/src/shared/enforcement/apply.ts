import type { EnforcementState } from '@fokuslah/schemas';
import { isFreshEnforcementState } from '@fokuslah/shared';
import { RedirectEvidence } from './navigation';
import {
  buildRules,
  firstPartyHosts,
  managedRuleId,
  type EnforcementRule,
  type RuleConfig,
} from './rules';

export type DnrPort = {
  getDynamicRules(): Promise<{ id: number }[]>;
  updateDynamicRules(options: {
    removeRuleIds: number[];
    addRules: EnforcementRule[];
  }): Promise<void>;
};

// Chrome and Firefox can return object properties in different orders.
function stable(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(stable).join(',') + ']';
  if (value !== null && typeof value === 'object') {
    return (
      '{' +
      Object.entries(value)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([key, v]) => JSON.stringify(key) + ':' + stable(v))
        .join(',') +
      '}'
    );
  }
  return JSON.stringify(value);
}

async function apply(port: DnrPort, wanted: EnforcementRule[], existing: { id: number }[]) {
  const desired = new Map(wanted.map((rule) => [rule.id, rule]));
  const removeRuleIds: number[] = [];
  for (const rule of existing) {
    if (!managedRuleId(rule.id)) continue;
    if (desired.has(rule.id) && stable(desired.get(rule.id)) === stable(rule))
      desired.delete(rule.id);
    else removeRuleIds.push(rule.id);
  }
  if (removeRuleIds.length || desired.size)
    await port.updateDynamicRules({ removeRuleIds, addRules: [...desired.values()] });
}

export function createEnforcementRules(
  config: RuleConfig & {
    dnr: DnrPort;
    now: () => number;
    uuid?: () => string;
    canDisclose?: (tabId: number, exactUrl: string) => boolean;
  },
) {
  const uuid = config.uuid ?? (() => crypto.randomUUID());
  let marker = uuid();
  let active: EnforcementState | null = null;
  let version = -1;
  let tail: Promise<void> = Promise.resolve();
  const evidence = new RedirectEvidence(
    config.blockedPageUrl,
    firstPartyHosts(config),
    config.now,
    config.canDisclose,
  );
  const live = () =>
    active && isFreshEnforcementState(active, new Date(config.now())) ? active : null;

  async function reconcile(next: EnforcementState | null) {
    const now = config.now();
    if (next && next.version < version && live()) return;
    // Do not reinstall an old lease after the newer one expired. Explicit null is the caller's
    // owner/feature reset. On worker wake the runtime hands us its owner-bound persisted lease.
    const target =
      next && next.version >= version && isFreshEnforcementState(next, new Date(now))
        ? active?.version === next.version
          ? active
          : next
        : null;
    if (!next || target?.version !== active?.version) evidence.clear();
    if (!next) {
      marker = uuid();
      version = -1;
    }
    const existing = await config.dnr.getDynamicRules();
    const currentMarker = marker;
    try {
      await apply(config.dnr, buildRules(target, config, config.now(), currentMarker), existing);
      if (target && !isFreshEnforcementState(target, new Date(config.now()))) {
        await apply(config.dnr, [], await config.dnr.getDynamicRules());
      }
      active = target;
      if (next) version = Math.max(version, next.version);
    } catch (error) {
      active = null;
      evidence.clear();
      // Never silently retain a superseded blocking policy when the browser rejects a new rule.
      await apply(config.dnr, [], await config.dnr.getDynamicRules());
      throw error;
    }
  }
  function verified(senderUrl: string) {
    const state = live();
    if (!state || state.web.mode === 'OFF') return null;
    const generic = config.blockedPageUrl + '#' + marker;
    if (senderUrl === generic && state.web.mode === 'ALLOWLIST') return { domain: null };
    const prefix = config.blockedPageUrl + '?d=';
    const suffix = '#' + marker;
    if (senderUrl.startsWith(prefix) && senderUrl.endsWith(suffix)) {
      const domain = senderUrl.slice(prefix.length, -suffix.length);
      if (state.web.blockedDomains.includes(domain)) return { domain };
    }
    return null;
  }
  return {
    reconcile(next: EnforcementState | null): Promise<void> {
      const work = tail.then(() => reconcile(next));
      tail = work.catch(() => {});
      return work;
    },
    isBlockedPage: (senderUrl: string) => verified(senderUrl) !== null,
    observeNavigation: (tabId: number, url: string | undefined, incognito: boolean | undefined) =>
      evidence.observe(tabId, url, incognito, live()),
    consumeBlockedTarget(tabId: number, senderUrl: string, incognito: boolean | undefined) {
      const verifiedPage = verified(senderUrl);
      return evidence.consume(
        tabId,
        verifiedPage?.domain ?? null,
        verifiedPage !== null,
        incognito,
      );
    },
    forgetTab: (tabId: number) => evidence.forget(tabId),
  };
}
