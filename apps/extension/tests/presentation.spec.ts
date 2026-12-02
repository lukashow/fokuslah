import { describe, expect, it, vi } from 'vitest';
import en from '../public/_locales/en/messages.json';
import ms from '../public/_locales/ms/messages.json';
import zh from '../public/_locales/zh_CN/messages.json';
import { duration, failureMessage, phaseMessage } from '../src/ui/presentation';
import { disableNudge, enableNudge, nudgePermissions } from '../src/ui/nudge-preference';

describe('extension-owned copy', () => {
  it.each([ms, zh])('keeps all labels and placeholder names in sync', (catalog) => {
    expect(Object.keys(catalog).sort()).toEqual(Object.keys(en).sort());
    expect(Object.values(catalog).every((entry) => entry.message.trim() !== '')).toBe(true);
    expect(catalog.dailyProgressValue.placeholders).toEqual(en.dailyProgressValue.placeholders);
    expect(catalog.nudgeBannerMessage.message).not.toContain('$');
  });
  it('never echoes raw server errors or unknown phase data', () => {
    expect(failureMessage('private tokens or URLs')).toBe('errorGeneric');
    expect(phaseMessage('private title')).toBe('unavailable');
    expect(phaseMessage('AUTO_PAUSED')).toBe('phaseAutoPaused');
    expect(duration(null)).toBeNull();
    expect(duration(-4)).toBe('0:00');
    expect(duration(601)).toBe('10:01');
  });
});

describe('AC-ENF-11 optional nudge consent', () => {
  function ports() {
    return {
      request: vi.fn(async () => true),
      remove: vi.fn(async () => true),
      setPreference: vi.fn(async (_: boolean) => true),
    };
  }
  it('requests only the two optional permissions and saves an opt-in only after a grant', async () => {
    expect(nudgePermissions).toEqual(['scripting', 'webNavigation']);
    const p = ports();
    p.request.mockResolvedValue(false);
    expect(await enableNudge(p)).toBe(false);
    expect(p.setPreference).not.toHaveBeenCalled();
    p.request.mockResolvedValue(true);
    expect(await enableNudge(p)).toBe(true);
    expect(p.setPreference).toHaveBeenCalledWith(true);
  });
  it('releases optional access if saving the grant fails; disable revokes even on failure', async () => {
    const p = ports();
    p.setPreference.mockRejectedValue(new Error('offline'));
    await expect(enableNudge(p)).rejects.toThrow('offline');
    expect(p.remove).toHaveBeenCalledTimes(1);
    await expect(disableNudge(p)).rejects.toThrow('offline');
    expect(p.setPreference).toHaveBeenCalledWith(false);
    expect(p.remove).toHaveBeenCalledTimes(2);
  });
});
