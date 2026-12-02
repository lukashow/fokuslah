import { renderToStaticMarkup } from 'react-dom/server';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import en from '../public/_locales/en/messages.json';
import { Popup } from '../src/entrypoints/popup/App';
import { Options } from '../src/entrypoints/options/App';
import { Blocked } from '../src/entrypoints/blocked/App';
import type { Snapshot } from '../src/shared/messages';
import type { MessageKey } from '../src/ui/presentation';

const fixture = vi.hoisted(() => ({ state: {} as Partial<Snapshot> }));
vi.mock('wxt/browser', () => ({ browser: {} }));
vi.mock('../src/ui/i18n', () => ({
  displayLocale: () => 'en',
  message: (key: MessageKey) => en[key].message,
}));
vi.mock('../src/ui/surface', () => ({
  Frame: ({ children }: { children: ReactNode }) => children,
  useSurface: () => ({
    snapshot: {
      remainingSeconds: null,
      progressMinutes: null,
      targetMinutes: null,
      ...fixture.state,
    },
    busy: false,
  }),
}));
afterEach(() => {
  fixture.state = {};
});
describe('extension pages', () => {
  it('shows an accessible credential form and registration only while signed out', () => {
    const html = renderToStaticMarkup(<Popup />);
    expect(html).toContain('for="email"');
    expect(html).toContain('type="password"');
    expect(html).toContain('Create an account');
    expect(html).not.toContain('Stop session');
  });
  it.each([
    ['PAUSED', 'Resume'],
    ['FOCUS', 'Pause'],
  ])('offers the correct owner action for %s', (phase, action) => {
    fixture.state = { signedIn: true, sessionId: 'session-a', phase, connected: true };
    const html = renderToStaticMarkup(<Popup />);
    expect(html).toContain(action);
    expect(html).toContain('Stop session');
    expect(html).toContain('Sign out');
    expect(html).not.toContain('type="password"');
  });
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
      goal: 'Secret Work',
      blockedDomains: ['other.example'],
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
