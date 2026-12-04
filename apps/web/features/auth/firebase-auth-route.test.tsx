import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { TERMS_VERSION } from '@fokuslah/shared';
import { FirebaseAuthRoute } from './firebase-auth-route';

const fixture = vi.hoisted(() => ({
  post: vi.fn(),
  returnedUser: vi.fn(),
  session: vi.fn(),
  replace: vi.fn(),
  signOut: vi.fn(),
  sendEmailVerification: vi.fn(),
  clearReturnedUser: vi.fn(),
}));

vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams() }));
vi.mock('next-intl', () => ({
  useLocale: () => 'zh-CN',
  useTranslations: () => Object.assign((key: string) => key, { has: () => true }),
}));
vi.mock('@/components/design', () => ({ PillButton: 'button' }));
vi.mock('@/i18n/navigation', () => ({ Link: 'a', useRouter: () => fixture }));
vi.mock('@/lib/api-client', () => ({ api: { POST: fixture.post } }));
vi.mock('@/providers/auth-provider', () => ({
  useAuthStore: (
    select: (state: { session: null; setSession: typeof fixture.session }) => unknown,
  ) => select({ session: null, setSession: fixture.session }),
}));
vi.mock('./login-form', () => ({ LoginForm: () => null }));
vi.mock('./forgot-password-form', () => ({ ForgotPasswordForm: () => null }));
vi.mock('./register-form', () => ({ RegisterForm: () => null }));
vi.mock('./verify-email-panel', () => ({ VerifyEmailPanel: () => null }));
vi.mock('./firebase-client', () => ({
  returnedUser: fixture.returnedUser,
  clearReturnedUser: fixture.clearReturnedUser,
  githubEmailToken: (result: { emailProof?: string }) => result.emailProof,
  openFirebase: async () => ({}),
  sdk: { signOut: fixture.signOut, sendEmailVerification: fixture.sendEmailVerification },
}));

let container: HTMLDivElement;
let root: Root;

function githubReturn(email: string | null = 'private@example.test') {
  fixture.returnedUser.mockResolvedValue({
    providerId: 'github.com',
    emailProof: 'fixture-proof',
    user: {
      email,
      emailVerified: false,
      displayName: 'Test Student',
      getIdToken: async () => 'fixture-id',
    },
  });
}

function brokerError(code: string) {
  fixture.post.mockResolvedValueOnce({
    error: { error: { code, message: code, requestId: 'fixture-request' } },
  });
}

async function mount(route: 'login' | 'register') {
  await act(async () => root.render(<FirebaseAuthRoute route={route} />));
  await vi.waitFor(() => expect(fixture.returnedUser).toHaveBeenCalled());
  await act(async () => await vi.dynamicImportSettled());
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubEnv('NEXT_PUBLIC_FEATURE_FIREBASE_AUTH', 'true');
  vi.stubEnv('NEXT_PUBLIC_FIREBASE_API_KEY', 'test');
  vi.stubEnv('NEXT_PUBLIC_FIREBASE_PROJECT_ID', 'test');
  vi.stubEnv('NEXT_PUBLIC_FIREBASE_APP_ID', 'test');
  vi.stubEnv('NEXT_PUBLIC_FIREBASE_GITHUB_EMAIL_PROOF', 'true');
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it('regression: a new GitHub user returned to localized login can finish explicit signup', async () => {
  githubReturn();
  brokerError('AUTH_FIREBASE_SIGNUP_REQUIRED');
  await mount('login');
  expect(container.querySelector('h1')?.textContent).toBe('registerTitle');
  const terms = container.querySelector<HTMLInputElement>('input[type=checkbox]')!;
  const submit = container.querySelector<HTMLButtonElement>('button[type=submit]')!;
  expect(terms.checked).toBe(false);
  expect(submit.disabled).toBe(true);
  expect(fixture.signOut).not.toHaveBeenCalled();
  expect(fixture.sendEmailVerification).not.toHaveBeenCalled();
  expect(fixture.post).toHaveBeenCalledExactlyOnceWith('/auth/firebase', {
    body: { intent: 'LOGIN', idToken: 'fixture-id', githubAccessToken: 'fixture-proof' },
  });
  fixture.post.mockResolvedValueOnce({
    data: {
      accessToken: 'fixture-app-token',
      accessTokenExpiresAt: '2026-12-04T12:00:00Z',
      user: { id: 'fixture-user', status: 'ACTIVE', onboarding: { completed: false } },
    },
  });
  await act(async () => terms.click());
  expect(submit.disabled).toBe(false);
  await act(async () => submit.click());
  expect(fixture.post).toHaveBeenCalledTimes(2);
  expect(fixture.post).toHaveBeenLastCalledWith('/auth/firebase', {
    body: expect.objectContaining({
      intent: 'SIGNUP',
      idToken: 'fixture-id',
      githubAccessToken: 'fixture-proof',
      displayName: 'Test Student',
      acceptTerms: true,
      termsVersion: TERMS_VERSION,
      locale: 'zh-CN',
    }),
  });
  expect(fixture.signOut).toHaveBeenCalledTimes(1);
  expect(fixture.replace).toHaveBeenCalledWith('/onboarding');
});

it('keeps an already-correct register return on the Terms form without a login exchange', async () => {
  githubReturn();
  await mount('register');
  expect(container.querySelector('h1')?.textContent).toBe('registerTitle');
  expect(container.querySelector<HTMLInputElement>('input[type=checkbox]')?.checked).toBe(false);
  expect(fixture.post).not.toHaveBeenCalled();
});

it('keeps verification email when the GitHub proof is rejected', async () => {
  githubReturn();
  brokerError('AUTH_EMAIL_NOT_VERIFIED');
  await mount('login');
  expect(container.querySelector('[role=status]')?.textContent).toBe('verificationSent');
  expect(fixture.sendEmailVerification).toHaveBeenCalledTimes(1);
  expect(fixture.post).toHaveBeenCalledTimes(1);
  expect(fixture.session).not.toHaveBeenCalled();
});

it('keeps GitHub proof for a signup retry after a transient failure', async () => {
  githubReturn();
  fixture.post.mockRejectedValueOnce(new TypeError('network unavailable')).mockResolvedValueOnce({
    data: {
      accessToken: 'fixture-app-token',
      accessTokenExpiresAt: '2026-12-04T12:00:00Z',
      user: { id: 'fixture-user', status: 'ACTIVE', onboarding: { completed: false } },
    },
  });
  await mount('register');
  const terms = container.querySelector<HTMLInputElement>('input[type=checkbox]')!;
  const submit = container.querySelector<HTMLButtonElement>('button[type=submit]')!;
  await act(async () => terms.click());
  await act(async () => submit.click());
  expect(container.querySelector('[role=alert]')?.textContent).toBe('GENERIC');
  await act(async () => submit.click());
  expect(fixture.post).toHaveBeenCalledTimes(2);
  for (const [, request] of fixture.post.mock.calls) {
    expect(request.body).toMatchObject({ intent: 'SIGNUP', githubAccessToken: 'fixture-proof' });
  }
  expect(fixture.replace).toHaveBeenCalledWith('/onboarding');
});

it.each([null, '42+student@USERS.NOREPLY.GITHUB.COM'])(
  'shows a recovery instruction instead of attempting email verification for %s',
  async (email) => {
    githubReturn(email);
    await mount('register');
    expect(container.querySelector('[role=status]')?.textContent).toBe('githubEmailRequired');
    expect(fixture.post).not.toHaveBeenCalled();
    expect(fixture.sendEmailVerification).not.toHaveBeenCalled();
    expect(fixture.signOut).toHaveBeenCalledOnce();
  },
);

it('signs an existing GitHub user in without showing the Terms form', async () => {
  githubReturn();
  fixture.post.mockResolvedValueOnce({
    data: {
      accessToken: 'fixture-app-token',
      accessTokenExpiresAt: '2026-12-04T12:00:00Z',
      user: { id: 'fixture-user', status: 'ACTIVE', onboarding: { completed: true } },
    },
  });
  await mount('login');
  expect(container.querySelector('input[type=checkbox]')).toBeNull();
  expect(fixture.post).toHaveBeenCalledTimes(1);
  expect(fixture.session).toHaveBeenCalledWith(expect.objectContaining({ userId: 'fixture-user' }));
  expect(fixture.replace).toHaveBeenCalledWith('/dashboard');
});

it.each(['google', 'disabled', 'email collision'])(
  'does not switch from login into signup for %s',
  async (scenario) => {
    githubReturn();
    if (scenario === 'google')
      fixture.returnedUser.mockResolvedValue({
        providerId: 'google.com',
        user: { emailVerified: true, getIdToken: async () => 'fixture-id' },
      });
    if (scenario === 'disabled') vi.stubEnv('NEXT_PUBLIC_FIREBASE_GITHUB_EMAIL_PROOF', 'false');
    const code =
      scenario === 'email collision' ? 'AUTH_EMAIL_TAKEN' : 'AUTH_FIREBASE_SIGNUP_REQUIRED';
    brokerError(code);
    await mount('login');
    expect(container.querySelector('h1')?.textContent).toBe('loginTitle');
    expect(container.querySelector('[role=alert]')?.textContent).toBe(code);
    expect(fixture.post).toHaveBeenCalledTimes(1);
    expect(fixture.signOut).toHaveBeenCalledTimes(1);
    expect(fixture.session).not.toHaveBeenCalled();
  },
);
