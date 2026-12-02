import { launcherStatus } from '../src/shared/snapshot';
import { describe, expect, it } from 'vitest';
import en from '../public/_locales/en/messages.json';
import ms from '../public/_locales/ms/messages.json';
import zh from '../public/_locales/zh_CN/messages.json';
import { duration, failureMessage } from '../src/ui/presentation';

describe('extension-owned copy', () => {
  it.each([ms, zh])('keeps all labels and placeholder names in sync', (catalog) => {
    expect(Object.keys(catalog).sort()).toEqual(Object.keys(en).sort());
    expect(Object.values(catalog).every((entry) => entry.message.trim() !== '')).toBe(true);
    expect(catalog.dailyProgressValue.placeholders).toEqual(en.dailyProgressValue.placeholders);
    expect(catalog.nudgeBannerMessage.message).not.toContain('$');
  });
  it('never echoes raw server errors and formats only valid blocked-page times', () => {
    expect(failureMessage('private tokens or URLs')).toBe('errorGeneric');
    expect(duration(null)).toBeNull();
    expect(duration(-4)).toBe('0:00');
    expect(duration(601)).toBe('10:01');
  });
});

it('requires positive host access, registration and a live connection; missing required permission wins', () => {
  for (const access of [true, false, null])
    for (const registered of [true, false])
      for (const live of [true, false])
        expect(launcherStatus(access, registered, live)).toBe(
          access === false
            ? 'permissionNeeded'
            : access && registered && live
              ? 'connected'
              : 'disconnected',
        );
});
