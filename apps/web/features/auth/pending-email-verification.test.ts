import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TERMS_VERSION } from '@fokuslah/shared';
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
    rememberPendingVerification(
      'fixture',
      { displayName: 'Name', termsVersion: TERMS_VERSION },
      9500,
    );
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
