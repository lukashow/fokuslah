import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  emailActionSettings,
  readPendingVerification,
  rememberPendingVerification,
  VERIFICATION_TTL,
} from './pending-email-verification';

beforeEach(() => {
  sessionStorage.clear();
  vi.stubEnv('NEXT_PUBLIC_FIREBASE_PROJECT_ID', 'project-fixture');
  vi.useFakeTimers();
  vi.setSystemTime(10000);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe('pending email verification', () => {
  it('expires exactly five minutes after dispatch and never renews on read', () => {
    rememberPendingVerification('fixture', 9500);
    vi.setSystemTime(9500 + VERIFICATION_TTL - 1);
    expect(readPendingVerification()?.uid).toBe('fixture');
    vi.setSystemTime(9500 + VERIFICATION_TTL);
    expect(readPendingVerification()).toBeUndefined();
    expect(sessionStorage.length).toBe(0);
  });

  it('does not resume in another configured project', () => {
    rememberPendingVerification('fixture');
    vi.stubEnv('NEXT_PUBLIC_FIREBASE_PROJECT_ID', 'different-project');
    expect(readPendingVerification()).toBeUndefined();
  });

  it('does not recover the name or Terms from a legacy pending record', () => {
    sessionStorage.setItem(
      'fokuslah-pending-email',
      JSON.stringify({
        uid: 'fixture',
        project: 'project-fixture',
        expiresAt: 10_000 + VERIFICATION_TTL,
        signup: { displayName: 'Old consent', termsVersion: 'old' },
      }),
    );
    expect(readPendingVerification()).toEqual({
      uid: 'fixture',
      project: 'project-fixture',
      expiresAt: 10_000 + VERIFICATION_TTL,
    });
  });

  it('uses the same-origin localized continuation, not the OAuth handler', () => {
    expect(emailActionSettings('ms', 'verifyEmail')).toEqual({
      url: location.origin + '/ms/auth/action?flow=verifyEmail',
      handleCodeInApp: false,
    });
    expect(emailActionSettings('ms', 'resetPassword')).toEqual({
      url: location.origin + '/ms/auth/action',
      handleCodeInApp: false,
    });
  });
});
