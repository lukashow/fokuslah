import { describe, expect, it } from 'vitest';
import { assessActivePage, hostChallenge } from '../src/shared/monitoring/page-eligibility';
const origin = 'https://public.example.com',
  focus = 'https://focus.example.org';
const win = { focused: true, id: 3, incognito: false };
const tab = {
  id: 7,
  active: true,
  incognito: false,
  discarded: false,
  windowId: 3,
  status: 'complete',
  url: origin + '/guide',
};
const privateSite = () => false;
const known = (u: string) => u === tab.url;
describe('BR-SCR-14 active-document eligibility', () => {
  it.each([
    { incognito: true },
    { incognito: undefined },
    { windowId: 4 },
    { discarded: true },
    { active: false },
    { status: 'loading' },
    { pendingUrl: origin + '/payment' },
    ...[
      'about:blank',
      'chrome-extension://id/guide',
      'https://wallet.example.com/guide',
      'https://name:password@public.example.com/guide',
      origin + '/oauth',
      origin + '/account/recovery',
      origin + '/banking',
      origin + '/password-manager',
      origin + '/guide/account',
      origin + '/guide?token=secret',
      origin + '/guide#/private',
    ].map((url) => ({ url })),
  ])('never discloses an excluded or uncertain page', (change) => {
    expect(
      assessActivePage({ ...tab, ...change }, win, focus, privateSite, known),
    ).not.toHaveProperty('domain');
  });
  it('fails closed on missing focused window, safety evidence or owner exclusions', () => {
    expect(assessActivePage(tab, null, focus, privateSite, known)).toEqual({ privacy: 'UNKNOWN' });
    expect(assessActivePage(tab, { ...win, focused: false }, focus, privateSite, known)).toEqual({
      privacy: 'UNKNOWN',
    });
    expect(assessActivePage(tab, { ...win, incognito: true }, focus, privateSite, known)).toEqual({
      privacy: 'EXCLUDED',
    });
    expect(assessActivePage(tab, win, focus, () => undefined, known)).toEqual({
      privacy: 'UNKNOWN',
    });
    expect(assessActivePage(tab, win, focus, () => true, known)).toEqual({ privacy: 'EXCLUDED' });
    expect(assessActivePage(tab, win, focus, privateSite, () => false)).toEqual({
      privacy: 'UNKNOWN',
    });
  });
  it('never reads a title for ordinary eligibility', () => {
    const noTitle = {
      ...tab,
      get title(): never {
        throw new Error('not requested');
      },
    };
    expect(assessActivePage(noTitle, win, focus, privateSite, known)).toEqual({
      privacy: 'ELIGIBLE',
      domain: 'example.com',
    });
  });
  it('recognizes only an exact, foreground top-level first-party focus capability', () => {
    const id = crypto.randomUUID(),
      path = focus + '/en/focus',
      proof = '#fk-screen=' + id;
    expect(hostChallenge({ ...tab, url: path + proof }, win, focus)).toBe(id);
    for (const url of [
      path + '?x=1' + proof,
      focus + '/en/login' + proof,
      focus + '.bad.org/en/focus' + proof,
      path + '#fake=' + id,
      path + proof + '&token=x',
      'https://guest:secret@focus.example.org/en/focus' + proof,
    ])
      expect(hostChallenge({ ...tab, url }, win, focus)).toBeNull();
    expect(hostChallenge({ ...tab, incognito: true, url: path + proof }, win, focus)).toBeNull();
  });
});
