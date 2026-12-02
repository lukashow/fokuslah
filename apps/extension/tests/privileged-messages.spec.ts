import { ExtensionCommandSchema } from '@fokuslah/schemas';
import { describe, expect, it } from 'vitest';
import { permits, senderPage } from '../src/shared/sender';

describe('receive only authenticated top-level packaged pages', () => {
  const root = 'chrome-extension://abc/';
  const sender = { id: 'abc', frameId: 0, tab: { id: 5, incognito: false } };
  const source = (url: string, id = 'abc', frameId = 0) =>
    senderPage({ ...sender, url, id, frameId }, 'abc', root);
  it('denies external ids, content scripts, subframes and spoofed prefixes', () => {
    expect(source(root + 'popup.html', 'foreign')).toBeNull();
    expect(source(root + 'popup.html', 'abc', 2)).toBeNull();
    for (const url of [
      'https://abc/popup.html',
      root + 'popup.html?tab=3',
      'chrome-extension://abc.evil/options.html',
      'invalid',
      root + 'assets/banner.js',
    ])
      expect(source(url)).toBeNull();
    expect(source(root + 'options.html')).toBe('options');
    expect(source(root + 'blocked.html?d=example.test#opaque')).toBe('blocked');
  });
  it('blocked pages cannot fetch private state, options, credentials or session controls', () => {
    expect(permits('blocked', { type: 'BLOCKED_VIEW' })).toBe(true);
    expect(permits('blocked', { type: 'OPEN_WEB', destination: 'focus' })).toBe(true);
    for (const cmd of [
      { type: 'LOGIN', email: 'm@example.org', password: 'not-a-real-secret' },
      { type: 'LOGOUT' },
      { type: 'SNAPSHOT' },
      { type: 'OPEN_OPTIONS' },
      { type: 'OPEN_WEB', destination: 'enforcement' },
      { type: 'PREFERENCE', nudge: true },
    ] as const)
      expect(permits('blocked', cmd)).toBe(false);
    for (const action of ['pause', 'resume', 'end']) {
      expect(
        ExtensionCommandSchema.safeParse({
          type: 'SESSION',
          expectedSessionId: crypto.randomUUID(),
          action,
        }).success,
      ).toBe(false);
    }
    for (const type of ['PREFERENCE', 'UNLOCK'] as const) {
      const command = type === 'PREFERENCE' ? { type, nudge: true } : { type, phrase: 'phrase' };
      expect(permits('popup', command)).toBe(false);
    }
  });
  it('rejects arbitrary endpoints, caller-selected intercept identity or malformed command payloads', () => {
    for (const body of [
      { type: 'OPEN_WEB', destination: 'https://elsewhere.invalid' },
      { type: 'BLOCKED_VIEW', domain: 'example.org' },
      { type: 'GET_TOKEN' },
      { type: 'UNLOCK', phrase: '' },
      { type: 'SESSION', expectedSessionId: 'not-an-id', action: 'end' },
    ])
      expect(ExtensionCommandSchema.safeParse(body).success).toBe(false);
  });
});
