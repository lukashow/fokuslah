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
async function render(mode = 'verifyEmail') {
  history.replaceState(
    { nextState: true },
    '',
    '/en/auth/action?mode=' + mode + '&oobCode=fixture',
  );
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
  expect(f.complete).toHaveBeenCalledWith('en', expect.any(AbortSignal), 'fixture@example.test');
  expect(location.search).toBe('');
  expect(history.state).toEqual({ nextState: true });
  expect(host.textContent).toContain('verifiedContinue');
  expect(f.replace).not.toHaveBeenCalled();
});

it('navigates after a successful same-tab exchange', async () => {
  f.complete.mockResolvedValueOnce({
    accessToken: 'app-token',
    accessTokenExpiresAt: '2026-12-05T00:00:00Z',
    user: { id: 'user' },
  });
  await render();
  expect(f.replace).toHaveBeenCalledExactlyOnceWith('/onboarding', { locale: 'en' });
});

it.each([
  ['auth/expired-action-code', 'actionExpired'],
  ['auth/invalid-action-code', 'actionInvalid'],
])('shows %s without applying or exchanging', async (code, key) => {
  f.check.mockRejectedValueOnce({ code });
  await render();
  expect(host.querySelector('[role=alert]')?.textContent).toBe(key);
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
