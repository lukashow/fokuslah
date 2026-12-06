import type { EnforcementState } from '@fokuslah/schemas';
import { isWebNavigationBlocked } from '@fokuslah/shared';
import { describe, expect, it } from 'vitest';
import { buildRules, firstPartyHosts, type EnforcementRule } from '../src/shared/enforcement/rules';

const now = Date.UTC(2026, 0, 1);
const config = {
  webOrigin: 'https://app.fokuslah.test',
  apiOrigin: 'https://api.fokuslah.test/api/v1',
  blockedPageUrl: 'chrome-extension://abc/blocked.html',
};
const marker = '00000000-0000-4000-8000-000000000001';
const state = (web: EnforcementState['web']): EnforcementState => ({
  version: 1,
  computedAt: new Date(now).toISOString(),
  validUntil: new Date(now + 60000).toISOString(),
  web,
  focusLock: { active: true },
  dailyLock: { active: false, progressMinutes: 0, targetMinutes: null },
  android: {
    active: false,
    blockedPackages: [],
    suppressNotifications: false,
    notificationSuppressionMode: 'BLOCKED_APPS',
  },
});
// Interpret only the generated subset; exercise top-frame, protocol, domain suffix and precedence.
function redirect(
  rules: EnforcementRule[],
  raw: string,
  frame: 'sub_frame' | 'main_frame' = 'main_frame',
) {
  const host = new URL(raw).hostname.replace(/\.$/, '');
  for (const rule of [...rules].sort((a, b) => b.priority - a.priority)) {
    const { condition: c, action: a } = rule;
    const re = new RegExp(c.regexFilter, 'i');
    if (
      frame !== c.resourceTypes[0] ||
      !re.test(raw) ||
      (c.requestDomains && !c.requestDomains.some((d) => d === host || host.endsWith('.' + d)))
    )
      continue;
    if (a.type === 'allow') return null;
    return 'url' in a.redirect
      ? a.redirect.url
      : raw.replace(re, a.redirect.regexSubstitution.replace(/\\(\d)/g, '$$$1'));
  }
  return null;
}
describe('FR-ENF-05 DNR generation for Chromium and Firefox', () => {
  const web: EnforcementState['web'] = {
    mode: 'BLOCKLIST',
    blockedDomains: ['youtube.com', 'example.co.uk', 'tenant.github.io'],
    allowedDomains: [],
  };
  it('AC-ENF-02: subdomains redirect to the packaged page with only a configured domain', () => {
    const rules = buildRules(state(web), config, now, marker);
    for (const [raw, domain] of [
      ['https://m.youtube.com:443/watch?token=private#secret', 'youtube.com'],
      ['http://learn.example.co.uk./private', 'example.co.uk'],
      ['https://alpha.tenant.github.io/private?a=sensitive', 'tenant.github.io'],
    ])
      expect(redirect(rules, raw!)).toBe(config.blockedPageUrl + '?d=' + domain + '#' + marker);
    expect(redirect(rules, 'https://notyoutube.com')).toBeNull();
    expect(redirect(rules, 'https://google.com')).toBeNull();
    expect(redirect(rules, 'https://youtube.com', 'sub_frame')).toBeNull();
  });
  it('AC-ENF-03: allowlists and daily deny overlay agree with the shared reference policy', () => {
    const policy = state({
      ...web,
      mode: 'ALLOWLIST',
      allowedDomains: ['notion.so', 'youtube.com'],
    });
    const rules = buildRules(policy, config, now, marker);
    for (const url of [
      'https://reddit.com/r/private',
      'https://www.notion.so/p',
      'https://m.youtube.com',
      'https://app.fokuslah.test:1234/',
      'http://api.fokuslah.test/v1',
      'https://sub.api.fokuslah.test/',
      'https://api.fokuslah.test.other.com',
      'about:blank',
      'chrome://settings',
      'file:///index.html',
      config.blockedPageUrl,
    ]) {
      expect(!!redirect(rules, url)).toBe(
        isWebNavigationBlocked(policy, new Date(now), new URL(url), true, firstPartyHosts(config)),
      );
    }
    // A generic denial must not transfer an arbitrary host/path/query into the extension's URL.
    expect(redirect(rules, 'https://mybank.example/secret')).toBe(
      config.blockedPageUrl + '#' + marker,
    );
  });
  it('batches at 100 without regex expansion or exposing user-authored text', () => {
    const blockedDomains = Array.from({ length: 200 }, (_, i) => 'd' + i + '.com');
    const rules = buildRules(state({ ...web, blockedDomains }), config, now, marker);
    expect(
      rules
        .filter((r) => r.action.type === 'redirect')
        .map((r) => r.condition.requestDomains?.length),
    ).toEqual([100, 100]);
    expect(JSON.stringify(rules[0]?.condition.regexFilter)).not.toContain('d199');
    expect(() =>
      buildRules(state({ ...web, blockedDomains: ['bogus.com/path'] }), config, now, marker),
    ).toThrow('Invalid policy domain');
  });
  it('AC-ENF-04: no rules when disabled, expired (exclusive boundary) or empty', () => {
    for (const [p, at] of [
      [null, now],
      [state({ ...web, mode: 'OFF' }), now],
      [state(web), now + 60000],
      [state({ ...web, blockedDomains: [] }), now],
    ] as const)
      expect(buildRules(p, config, at, marker)).toEqual([]);
  });
});
