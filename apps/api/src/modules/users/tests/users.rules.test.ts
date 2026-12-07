import { describe, expect, it } from 'vitest';
import { localDateIn, mergePreferences, nextStepOf } from '../users.rules';

describe('mergePreferences', () => {
  const base = {
    theme: 'SYSTEM',
    timezone: 'Asia/Kuala_Lumpur',
    notificationSettings: { soundId: 'chime-soft', volume: 70, types: {} },
    focusDefaults: { focusMinutes: 25, autoStartBreaks: true },
  };

  it('changes only the patched key (AC-USR-01)', () => {
    const merged = mergePreferences(base, { theme: 'DARK' });
    expect(merged).toEqual({ ...base, theme: 'DARK' });
    expect(merged.timezone).toBe(base.timezone);
  });

  it('merges nested objects and keeps untouched siblings', () => {
    const merged = mergePreferences(base, {
      notificationSettings: { volume: 30 },
      focusDefaults: { focusMinutes: 50 },
    });
    expect(merged.notificationSettings).toEqual({ ...base.notificationSettings, volume: 30 });
    expect(merged.focusDefaults).toEqual({ ...base.focusDefaults, focusMinutes: 50 });
  });

  it('replaces arrays and ignores undefined values', () => {
    const merged = mergePreferences(
      { alertTypes: ['SOUND'], volume: 70 },
      { alertTypes: ['OVERLAY'], volume: undefined },
    );
    expect(merged).toEqual({ alertTypes: ['OVERLAY'], volume: 70 });
  });
});

describe('localDateIn', () => {
  it('formats the local calendar date in the given zone', () => {
    const instant = new Date('2026-12-01T17:30:00.000Z');
    expect(localDateIn('UTC', instant)).toBe('2026-12-01');
    expect(localDateIn('Asia/Kuala_Lumpur', instant)).toBe('2026-12-02');
    expect(localDateIn('America/New_York', instant)).toBe('2026-12-01');
  });
});

describe('nextStepOf', () => {
  const user = (
    userCategory: string | null,
    completed = false,
    onboardingStep: string | null = null,
  ) => ({
    userCategory,
    onboardingCompletedAt: completed ? new Date() : null,
    onboardingStep,
  });

  it('returns null once onboarding is completed', () => {
    expect(nextStepOf(user('STUDENT', true), ['DAILY'])).toBeNull();
  });

  it('resumes at the first incomplete required step (AC-USR-05)', () => {
    expect(nextStepOf(user(null), [])).toBe('CATEGORY');
    expect(nextStepOf(user('STUDENT'), [])).toBe('GOALS');
    expect(nextStepOf(user('STUDENT'), ['WEEKLY'])).toBe('GOALS');
    expect(nextStepOf(user('STUDENT'), ['DAILY'])).toBe('FIRST_SESSION');
  });

  it('prefers the stored resume pointer for the seven-step flow', () => {
    expect(nextStepOf(user('STUDENT', false, 'WEEK'), ['DAILY'])).toBe('WEEK');
    expect(nextStepOf(user('STUDENT', false, 'BLOCKING'), ['DAILY'])).toBe('BLOCKING');
    expect(nextStepOf(user('STUDENT', false, 'PAIRING'), ['DAILY'])).toBe('PAIRING');
    expect(nextStepOf(user('STUDENT', false, 'NOT_A_STEP'), ['DAILY'])).toBe('FIRST_SESSION');
  });
});
