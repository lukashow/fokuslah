import { act, StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { EmailAction } from './email-action';
import { getAuthStore } from '@/stores/auth';

const f = vi.hoisted(() => ({
  check: vi.fn(),
  apply: vi.fn(),
  complete: vi.fn(),
  verifyReset: vi.fn(),
  confirmReset: vi.fn(),
  refresh: vi.fn(),
  replace: vi.fn(),
  channel: new EventTarget(),
}));
vi.mock('next-intl', () => ({
  useLocale: () => 'en',
  useTranslations: () => (key: string) => key,
}));
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href }: { href: string }) => <a href={href} />,
  useRouter: () => f,
}));
vi.mock('@/components/design', () => ({ PillButton: 'button' }));
vi.mock('./firebase-client', () => ({
  openFirebase: async () => ({}),
  sdk: {
    checkActionCode: f.check,
    applyActionCode: f.apply,
    verifyPasswordResetCode: f.verifyReset,
    confirmPasswordReset: f.confirmReset,
  },
}));
vi.mock('./complete-email-verification', () => ({
  authHint: () => document.cookie.split(';').some((part) => part.trim() === 'fk_auth=1'),
  completeEmailVerification: f.complete,
  authDestination: () => '/onboarding',
}));
vi.mock('./firebase-password-field', () => ({
  FirebasePasswordField: ({ onChange }: { onChange: (value: string) => void }) => (
    <input type="password" onChange={(event) => onChange(event.target.value)} />
  ),
}));
vi.mock('@/lib/api-client', () => ({ api: { POST: f.refresh } }));
vi.mock('./pending-email-verification', async (original) => ({
  ...(await original<typeof import('./pending-email-verification')>()),
  verificationChannel: () => f.channel,
  notifyVerification: vi.fn(),
}));
let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  vi.resetAllMocks();
  f.channel = Object.assign(new EventTarget(), { close: vi.fn() });
  getAuthStore().getState().clearSession();
  document.cookie = 'fk_auth=; Max-Age=0; path=/';
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  f.check.mockResolvedValue({ operation: 'VERIFY_EMAIL', data: { email: 'fixture@example.test' } });
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});
async function render(mode = 'verifyEmail', query = '?mode=' + mode + '&oobCode=fixture') {
  history.replaceState({ nextState: true }, '', '/en/auth/action' + query);
  await act(async () =>
    root.render(
      <StrictMode>
        <EmailAction />
      </StrictMode>,
    ),
  );
  await act(async () => vi.dynamicImportSettled());
}

it('applies one valid verification code without clicks and falls back with no pending user', async () => {
  await render();
  expect(f.check).toHaveBeenCalledOnce();
  expect(f.apply).toHaveBeenCalledExactlyOnceWith({}, 'fixture');
  expect(f.complete).toHaveBeenCalledWith(expect.any(AbortSignal), 'fixture@example.test');
  expect(location.search).toBe('');
  expect(history.state).toEqual({ nextState: true });
  expect(host.textContent).toContain('verifiedContinue');
  expect(f.replace).not.toHaveBeenCalled();
});

it('regression: a hosted verification handoff does not look like an expired link (CR-0029)', async () => {
  await render('verifyEmail', '?flow=verifyEmail');
  expect(host.querySelector('[role=alert]')).toBeNull();
  expect(host.querySelector('[role=status]')?.textContent).toBe('verificationContinueInSignup');
  expect(f.check).not.toHaveBeenCalled();
  expect(f.apply).not.toHaveBeenCalled();
  expect(f.refresh).not.toHaveBeenCalled();
});

it('shows accessible progress until the verification code has been applied', async () => {
  let finish: (() => void) | undefined;
  f.apply.mockImplementationOnce(() => new Promise<void>((resolve) => (finish = resolve)));
  await render();
  expect(host.querySelector('[role=status]')?.textContent).toBe('checkingAction');
  expect(host.querySelector('[role=alert]')).toBeNull();
  await act(async () => finish?.());
  expect(host.querySelector('[role=status]')?.textContent).toBe('verifiedContinue');
});

it.each([true, false])(
  'regression: a consumed verification link only restores a verified matching session: %s (CR-0029)',
  async (matches) => {
    document.cookie = 'fk_auth=1; path=/';
    f.apply.mockRejectedValueOnce({ code: 'auth/invalid-action-code' });
    f.refresh.mockResolvedValueOnce({
      data: {
        accessToken: 'test-token',
        accessTokenExpiresAt: '2026-12-05',
        user: {
          id: 'expected',
          email: matches ? 'fixture@example.test' : 'unrelated@example.test',
          emailVerified: true,
          firebaseSignIn: true,
        },
      },
    });
    await render();
    expect(f.refresh).toHaveBeenCalledOnce();
    expect(f.replace).toHaveBeenCalledTimes(matches ? 1 : 0);
    expect(host.querySelector('[role=alert]')).toBeNull();
    if (!matches)
      expect(host.querySelector('[role=status]')?.textContent).toBe('verificationContinueInSignup');
  },
);

it('navigates after a successful same-tab exchange', async () => {
  f.complete.mockResolvedValueOnce({
    accessToken: 'app-token',
    accessTokenExpiresAt: '2026-12-05T00:00:00Z',
    user: { id: 'user' },
  });
  await render();
  expect(f.replace).toHaveBeenCalledExactlyOnceWith('/onboarding', { locale: 'en' });
});

it('continues a verified signup to explicit setup instead of opening an app session', async () => {
  f.complete.mockResolvedValueOnce({
    signupUser: { uid: 'fixture' },
    expiresAt: Date.now() + 10_000,
  });
  await render();
  expect(f.replace).toHaveBeenCalledExactlyOnceWith('/register?finish=1', { locale: 'en' });
  expect(getAuthStore().getState().session).toBeNull();
});

it('keeps the reset form hidden while it validates the link', async () => {
  const validation = Promise.withResolvers<string>();
  f.verifyReset.mockReturnValueOnce(validation.promise);
  await render('resetPassword');
  expect(host.querySelector('[role=status]')?.textContent).toBe('checkingResetLink');
  expect(host.querySelector('input[type=password]')).toBeNull();
  await act(async () => validation.resolve('fixture@example.test'));
  expect(host.querySelector('input[type=password]')).not.toBeNull();
  expect(host.textContent).toContain('saveNewPassword');
  expect(f.apply).not.toHaveBeenCalled();
  expect(f.complete).not.toHaveBeenCalled();
});

it.each(['auth/expired-action-code', 'auth/invalid-action-code'])(
  'rejects a reset link before offering a password field: %s',
  async (code) => {
    f.verifyReset.mockRejectedValueOnce({ code });
    await render('resetPassword');
    expect(host.querySelector('input[type=password]')).toBeNull();
    expect(host.querySelector('a[href="/forgot-password"]')).not.toBeNull();
    expect(f.confirmReset).not.toHaveBeenCalled();
    expect(f.apply).not.toHaveBeenCalled();
  },
);

it.each([
  ['auth/expired-action-code', 'actionExpired'],
  ['auth/invalid-action-code', 'actionInvalid'],
])('shows %s without applying or exchanging', async (code, key) => {
  f.check.mockRejectedValueOnce({ code });
  await render();
  expect(host.querySelector('[role=alert]')?.textContent).toBe(key);
  expect(host.textContent).toContain('verificationTabHint');
  expect(f.apply).not.toHaveBeenCalled();
  expect(f.complete).not.toHaveBeenCalled();
});

it('rejects a code for a different operation', async () => {
  f.check.mockResolvedValueOnce({
    operation: 'PASSWORD_RESET',
    data: { email: 'fixture@example.test' },
  });
  await render();
  expect(f.apply).not.toHaveBeenCalled();
  expect(host.textContent).toContain('actionInvalid');
});

it.each([true, false])(
  'requires a matching first-party session after cross-tab completion: %s',
  async (matches) => {
    await render();
    f.refresh.mockResolvedValueOnce({
      data: {
        accessToken: 'test-token',
        accessTokenExpiresAt: '2026-12-05',
        user: {
          id: 'expected',
          email: matches ? 'fixture@example.test' : 'unrelated@example.test',
          emailVerified: true,
          firebaseSignIn: true,
        },
      },
    });
    await act(async () =>
      f.channel.dispatchEvent(new MessageEvent('message', { data: 'signed-in' })),
    );
    expect(f.refresh).toHaveBeenCalledExactlyOnceWith('/auth/refresh', {
      signal: expect.any(AbortSignal),
    });
    expect(f.replace).toHaveBeenCalledTimes(matches ? 1 : 0);
  },
);

it('validates a password reset before showing the password field, with no first-party exchange', async () => {
  await render('resetPassword');
  expect(f.verifyReset).toHaveBeenCalledExactlyOnceWith({}, 'fixture');
  expect(host.querySelector('input[type=password]')).not.toBeNull();
  expect(f.apply).not.toHaveBeenCalled();
  expect(f.complete).not.toHaveBeenCalled();
});
