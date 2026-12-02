import type { EnforcementState } from '@fokuslah/schemas';
import { isFreshEnforcementState, normalizeRegistrableDomain } from '@fokuslah/shared';

/** The common Chrome/Firefox DNR subset. No network observers or debug/feedback permission. */
export type EnforcementRule = {
  id: number;
  priority: number;
  action:
    | { type: 'allow' }
    | { type: 'redirect'; redirect: { url: string } | { regexSubstitution: string } };
  condition: { resourceTypes: ['main_frame']; regexFilter: string; requestDomains?: string[] };
};
export type RuleConfig = { webOrigin: string; apiOrigin: string; blockedPageUrl: string };
const FIRST_ID = 703000;
const END_ID = FIRST_ID + 1000;
export const managedRuleId = (id: number) => id >= FIRST_ID && id < END_ID;
const BATCH = 100; // FR-ENF-05
const HTTP = '^https?://';
const escapeRe = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function firstPartyHosts({ webOrigin, apiOrigin }: RuleConfig): string[] {
  return [
    ...new Set(
      [webOrigin, apiOrigin].map((origin) => {
        const url = new URL(origin);
        if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
          throw new Error('Invalid first-party origin');
        }
        return url.hostname.replace(/\.$/, '');
      }),
    ),
  ].sort();
}

function domains(input: string[]) {
  const values = [...new Set(input)].sort();
  if (values.some((domain) => normalizeRegistrableDomain(domain) !== domain)) {
    throw new Error('Invalid policy domain');
  }
  return values;
}

export function buildRules(
  state: EnforcementState | null,
  config: RuleConfig,
  now: number,
  marker: string,
): EnforcementRule[] {
  if (!state || !isFreshEnforcementState(state, new Date(now)) || state.web.mode === 'OFF')
    return [];
  const page = new URL(config.blockedPageUrl);
  if (
    !['chrome-extension:', 'moz-extension:'].includes(page.protocol) ||
    page.pathname !== '/blocked.html' ||
    page.search ||
    page.hash ||
    !/^[\da-f-]{36}$/i.test(marker)
  ) {
    throw new Error('Invalid packaged blocked page');
  }
  const rules: EnforcementRule[] = [];
  const add = (
    priority: number,
    action: EnforcementRule['action'],
    regexFilter: string,
    requestDomains?: string[],
  ) => {
    const id = FIRST_ID + rules.length;
    if (!managedRuleId(id)) throw new Error('Policy exceeds managed rule capacity');
    rules.push({
      id,
      priority,
      action,
      condition: {
        resourceTypes: ['main_frame'],
        regexFilter,
        ...(requestDomains ? { requestDomains } : {}),
      },
    });
  };
  const blocked = domains(state.web.blockedDomains);
  if (state.web.mode === 'ALLOWLIST') {
    // No arbitrary host can be copied into extension history. Attribution, when available, is in RAM.
    add(1, { type: 'redirect', redirect: { url: page.href + '#' + marker } }, HTTP);
    const allowed = domains(state.web.allowedDomains);
    for (let i = 0; i < allowed.length; i += BATCH)
      add(2, { type: 'allow' }, HTTP, allowed.slice(i, i + BATCH));
  }
  // Group by label count. With requestDomains restricting the match, group 3 can only be
  // an already-configured registrable domain, including private suffixes and multi-label PSLs.
  // The complete original URL is consumed; no username, subdomain, path or query survives.
  const groups = new Map<number, string[]>();
  for (const target of blocked) {
    const labels = target.split('.').length;
    const group = groups.get(labels) ?? [];
    group.push(target);
    groups.set(labels, group);
  }
  for (const [labels, group] of groups) {
    const filter =
      HTTP +
      '([^/@?#]*@)?([^./:@?#]+\\.)*([a-z0-9-]+(\\.[a-z0-9-]+){' +
      (labels - 1) +
      '})\\.?(:[0-9]+)?([/?#].*)?$';
    for (let i = 0; i < group.length; i += BATCH) {
      add(
        3,
        { type: 'redirect', redirect: { regexSubstitution: page.href + '?d=\\3#' + marker } },
        filter,
        group.slice(i, i + BATCH),
      );
    }
  }
  if (rules.length) {
    // requestDomains would exempt *every subdomain*. Only the exact app/API hosts are exempt.
    const exact = firstPartyHosts(config).map(escapeRe).join('|');
    add(4, { type: 'allow' }, HTTP + '([^/@?#]*@)?(' + exact + ')\\.?(:[0-9]+)?([/?#]|$)');
  }
  return rules;
}
