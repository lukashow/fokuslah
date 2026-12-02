import { renderToStaticMarkup } from 'react-dom/server';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import en from '../public/_locales/en/messages.json';
import ms from '../public/_locales/ms/messages.json';
import zh from '../public/_locales/zh_CN/messages.json';
import { Popup } from '../src/entrypoints/popup/App';
import { Options } from '../src/entrypoints/options/App';
import { Blocked } from '../src/entrypoints/blocked/App';
import type { BlockedSnapshot, OptionsSnapshot, PopupSnapshot } from '../src/shared/messages';
import type { MessageKey } from '../src/ui/presentation';

const fixture = vi.hoisted(() => ({
  locale: 'en' as 'en' | 'ms' | 'zh-CN',
  state: {} as Partial<
    Omit<BlockedSnapshot, 'kind'> & Omit<OptionsSnapshot, 'kind'> & Omit<PopupSnapshot, 'kind'>
  >,
}));
vi.mock('wxt/browser', () => ({ browser: {} }));
vi.mock('../src/ui/i18n', () => ({
  displayLocale: () => 'en',
  message: (key: MessageKey) => ({ en, ms, 'zh-CN': zh })[fixture.locale][key].message,
}));
vi.mock('../src/ui/surface', () => ({
  Frame: ({ children }: { children: ReactNode }) => children,
  useSurface: () => ({
    snapshot: {
      remainingSeconds: null,
      status: 'disconnected',
      ...fixture.state,
    },
    busy: false,
  }),
}));
afterEach(() => {
  fixture.state = {};
  fixture.locale = 'en';
});
describe('extension pages', () => {
  it.each(['en', 'ms', 'zh-CN'] as const)(
    'renders translated launcher actions and required permission status in %s',
    (locale) => {
      fixture.locale = locale;
      fixture.state = { signedIn: true, enforcementAvailable: true, status: 'permissionNeeded' };
      const catalog = { en, ms, 'zh-CN': zh }[locale];
      const html = renderToStaticMarkup(<Popup />);
      for (const key of [
        'openWeb',
        'openSettings',
        'openOptions',
        'permissionNeeded',
        'logout',
      ] as const)
        expect(html).toContain(catalog[key].message.replaceAll('&', '&amp;'));
    },
  );
  it('shows an accessible credential form and registration only while signed out', () => {
    const html = renderToStaticMarkup(<Popup />);
    expect(html).toContain('for="email"');
    expect(html).toContain('type="password"');
    expect(html).toContain('Create an account');
    expect(html).not.toContain('Stop session');
  });
  it.each(['connected', 'disconnected', 'permissionNeeded'] as const)(
    'shows only launcher actions and one %s status while signed in',
    (status) => {
      fixture.state = { signedIn: true, status, enforcementAvailable: true };
      const html = renderToStaticMarkup(<Popup />);
      for (const key of ['openWeb', 'openSettings', 'openOptions', 'logout', status] as const)
        expect(html).toContain(en[key].message.replaceAll('&', '&amp;'));
      expect(html.match(/role="status"/g)).toHaveLength(1);
      for (const key of [
        'pause',
        'resume',
        'end',
        'remaining',
        'focusLock',
        'dailyLock',
        'dailyProgress',
        'override',
      ] as const)
        expect(html).not.toContain(en[key].message);
      expect(html).not.toContain('type="password"');
      fixture.state.enforcementAvailable = false;
      expect(renderToStaticMarkup(<Popup />)).not.toContain(en.openSettings.message);
    },
  );
  it('shows optional nudge disclosure separately from account settings and site permissions', () => {
    fixture.state = { signedIn: true, enforcementAvailable: true };
    const html = renderToStaticMarkup(<Options />);
    expect(html).toContain(en.nudgeInfo.message);
    expect(html).toContain(en.openSettings.message);
    expect(html).toContain(en.accessInfo.message);
    expect(html).toContain(en.nudgeAccountOff.message);
    expect(html).not.toContain('>' + en.nudgeOn.message + '</button>');
    fixture.state = { signedIn: true, enforcementAvailable: true, nudgeAccountEnabled: true };
    expect(renderToStaticMarkup(<Options />)).toContain('>' + en.nudgeOn.message + '</button>');
  });
  it.each(['en', 'ms', 'zh-CN'] as const)(
    'describes account reminders as read-only and private sites as single-entry in %s',
    (locale) => {
      fixture.locale = locale;
      fixture.state = { signedIn: true, enforcementAvailable: true, nudgeAccountEnabled: true };
      const copy = { en, ms, 'zh-CN': zh }[locale];
      const html = renderToStaticMarkup(<Options />);
      for (const key of [
        'nudgeAccountLabel',
        'nudgeAccountReadOnly',
        'nudgeAccountOn',
        'nudgeBrowserLabel',
        'privateSiteLabel',
        'privateSiteAdd',
      ] as const)
        expect(html).toContain(copy[key].message);
      expect(html).toContain('placeholder="example.com"');
      expect(html).not.toMatch(/<textarea|type="checkbox"|role="switch"/);
    },
  );
  it('signed in with the browser feature disabled: no settings link, host grant, or nudge opt-in', () => {
    fixture.state = { signedIn: true, enforcementAvailable: false };
    const html = renderToStaticMarkup(<Options />);
    for (const cta of [en.openSettings, en.grant, en.nudgeOn])
      expect(html).not.toContain('>' + cta.message + '</button>');
  });
  it('still offers revocation when the owner no longer has server authority', () => {
    fixture.state = { signedIn: false, enforcementAvailable: false, nudge: true };
    expect(renderToStaticMarkup(<Options />)).toContain(en.nudgeOff.message);
  });
  it('never displays a session name, target list or unlock control on an unverified blocked page', () => {
    fixture.state = {
      active: false,
      unlockAvailable: false,
    };
    const html = renderToStaticMarkup(<Blocked />);
    expect(html).toContain(en.notBlocked.message);
    for (const sensitive of ['Secret Work', 'other.example', en.requestUnlock.message])
      expect(html).not.toContain(sensitive);
  });
  it('shows redacted actual block details; never embeds a raw return URL', () => {
    fixture.state = {
      active: true,
      unlockAvailable: true,
      blockedDomain: 'video.example',
      remainingSeconds: 62,
    };
    const html = renderToStaticMarkup(<Blocked />);
    expect(html).toContain('video.example');
    expect(html).toContain('1:02');
    expect(html).toContain(en.requestUnlock.message);
    expect(html).not.toMatch(/<a\s/);
  });
});
