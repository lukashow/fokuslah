import { act, type ComponentProps } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { TERMS_VERSION } from '@fokuslah/shared';
import { FirebaseAuthRoute } from './firebase-auth-route';
import { hasOAuthReturn, rememberOAuthReturn } from './oauth-return';
import { readPendingVerification } from './pending-email-verification';
import { getAuthStore } from '@/stores/auth';
import { rememberSocialSignup, takeSocialSignup } from './social-signup-intent';

const fixture = vi.hoisted(() => ({
  post: vi.fn(),
  returnedUser: vi.fn(),
  session: vi.fn(),
  replace: vi.fn(),
  signOut: vi.fn(),
  createUser: vi.fn(),
  signIn: vi.fn(),
  sendEmailVerification: vi.fn(),
  sendPasswordResetEmail: vi.fn(),
  validatePassword: vi.fn(),
  verifyPasswordResetCode: vi.fn(),
  confirmPasswordReset: vi.fn(),
  clearReturnedUser: vi.fn(),
  providerRedirect: vi.fn(),
  beginMailboxSocial: vi.fn(),
  auth: {
    currentUser: null as null | {
      uid: string;
      emailVerified: boolean;
      reload: () => Promise<void>;
      getIdToken: () => Promise<string>;
    },
    authStateReady: async () => undefined,
  },
  query: '',
  useFirebasePasswordFallback: false,
}));

vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(fixture.query) }));
vi.mock('next-intl', () => ({
  useLocale: () => 'zh-CN',
  useTranslations: () => Object.assign((key: string) => key, { has: () => true }),
}));
vi.mock('@/components/design', () => ({ PillButton: 'button' }));
vi.mock('@/i18n/navigation', () => ({
  Link: ({ onNavigate, ...props }: ComponentProps<'a'> & { onNavigate?: () => void }) => (
    <a
      {...props}
      onClick={
        onNavigate &&
        ((event) => {
          event.preventDefault();
          onNavigate();
        })
      }
    />
  ),
  useRouter: () => fixture,
}));
vi.mock('@/lib/api-client', () => ({
  api: {
    POST: (path: string, ...args: unknown[]) =>
      fixture.useFirebasePasswordFallback && path === '/auth/login'
        ? Promise.resolve({
            error: {
              error: {
                code: 'AUTH_INVALID_CREDENTIALS',
                message: 'Invalid credentials',
                requestId: 'fixture-request',
              },
            },
          })
        : fixture.post(path, ...args),
  },
}));
vi.mock('./mailbox-linking', () => ({ beginMailboxSocial: fixture.beginMailboxSocial }));
vi.mock('@/providers/auth-provider', () => ({
  useAuthStore: (
    select: (state: { session: null; setSession: typeof fixture.session }) => unknown,
  ) => select({ session: null, setSession: fixture.session }),
}));
vi.mock('./login-form', () => ({ LoginForm: () => <div data-testid="legacy-login" /> }));
vi.mock('./forgot-password-form', () => ({
  ForgotPasswordForm: () => <div data-testid="legacy-forgot" />,
}));
vi.mock('./verify-email-panel', () => ({ VerifyEmailPanel: () => null }));
vi.mock('./firebase-client', () => ({
  returnedUser: async () => {
    const result = await fixture.returnedUser();
    if (result?.user) fixture.auth.currentUser = result.user;
    return result;
  },
  clearReturnedUser: fixture.clearReturnedUser,
  githubEmailToken: (result: { emailProof?: string }) =>
    process.env.NEXT_PUBLIC_FIREBASE_GITHUB_EMAIL_PROOF === 'true' ? result.emailProof : undefined,
  providerRedirect: fixture.providerRedirect,
  openFirebase: async () => fixture.auth,
  sdk: {
    signOut: fixture.signOut,
    sendEmailVerification: fixture.sendEmailVerification,
    sendPasswordResetEmail: fixture.sendPasswordResetEmail,
    createUserWithEmailAndPassword: fixture.createUser,
    signInWithEmailAndPassword: async (...args: unknown[]) => {
      const result = await fixture.signIn(...args);
      if (result?.user) fixture.auth.currentUser = result.user;
      return result;
    },
    validatePassword: fixture.validatePassword,
    verifyPasswordResetCode: fixture.verifyPasswordResetCode,
    confirmPasswordReset: fixture.confirmPasswordReset,
  },
}));

let container: HTMLDivElement;
let root: Root;

function githubReturn(email: string | null = 'private@example.test') {
  fixture.returnedUser.mockResolvedValue({
    providerId: 'github.com',
    emailProof: 'fixture-proof',
    user: {
      uid: 'github-fixture',
      email,
      reload: async () => undefined,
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

it.each(['github', 'google'] as const)(
  'starts mailbox confirmation directly after a %s sign-in collision',
  async (provider) => {
    vi.stubEnv('NEXT_PUBLIC_FEATURE_FIREBASE_MAILBOX_LINKING', 'true');
    rememberOAuthReturn(provider);
    fixture.returnedUser.mockRejectedValueOnce(
      Object.assign(new Error(), { code: 'auth/account-exists-with-different-credential' }),
    );
    await mount('login');
    expect(fixture.beginMailboxSocial).toHaveBeenCalledExactlyOnceWith(`${provider}.com`);
    expect(fixture.session).not.toHaveBeenCalled();
    expect(hasOAuthReturn()).toBe(false);
  },
);

it('starts mailbox confirmation after an unapproved GitHub identity reaches the app API', async () => {
  vi.stubEnv('NEXT_PUBLIC_FEATURE_FIREBASE_MAILBOX_LINKING', 'true');
  githubReturn();
  brokerError('AUTH_INVALID_CREDENTIALS');
  await mount('login');
  expect(fixture.signOut).toHaveBeenCalled();
  expect(fixture.beginMailboxSocial).toHaveBeenCalledExactlyOnceWith('github.com');
  expect(fixture.session).not.toHaveBeenCalled();
});

beforeEach(() => {
  vi.resetAllMocks();
  fixture.query = '';
  fixture.auth.currentUser = null;
  fixture.useFirebasePasswordFallback = false;
  document.cookie = 'fk_auth=; Max-Age=0; path=/';
  sessionStorage.clear();
  getAuthStore().setState({ session: null, restored: true });
  window.history.replaceState(null, '', '/');
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  Object.defineProperty(navigator, 'locks', {
    configurable: true,
    value: {
      request: async (_name: string, _options: unknown, callback: (lock: object) => unknown) =>
        callback({}),
    },
  });
  vi.stubEnv('NEXT_PUBLIC_FEATURE_FIREBASE_AUTH', 'true');
  vi.stubEnv('NEXT_PUBLIC_FIREBASE_API_KEY', 'test');
  vi.stubEnv('NEXT_PUBLIC_FIREBASE_PROJECT_ID', 'test');
  vi.stubEnv('NEXT_PUBLIC_FIREBASE_APP_ID', 'test');
  vi.stubEnv('NEXT_PUBLIC_FIREBASE_GITHUB_EMAIL_PROOF', 'true');
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

it.each(['login', 'register'] as const)(
  'shows the appropriate sign-in or registration choices on %s',
  async (route) => {
    await mount(route);
    const choices = [...container.querySelectorAll('button')]
      .map((button) => button.textContent)
      .filter(Boolean);
    expect(choices).toEqual(
      route === 'login' ? ['google', 'github', 'existingPassword', 'signIn'] : ['google', 'github'],
    );
    expect(container.querySelector('[class~="icon-[tabler--brand-google]"]')).not.toBeNull();
    expect(container.querySelector('[class~="icon-[tabler--brand-github]"]')).not.toBeNull();
    expect(Boolean(container.querySelector('input[type="email"]'))).toBe(route === 'login');
    expect(container.querySelector('[role="checkbox"]')).toBeNull();
    expect(container.querySelector('input[autocomplete="nickname"]')).toBeNull();
    expect(Boolean(container.querySelector('input[type="password"]'))).toBe(route === 'login');
    expect(Boolean(container.querySelector('a[href="/login"]'))).toBe(route === 'register');
    expect(Boolean(container.querySelector('a[href="/forgot-password"]'))).toBe(false);
    expect(container.querySelector('a[href*="legacy="]')).toBeNull();
    expect(container.querySelector('a[href*="finish="]')).toBeNull();
  },
);

async function enterPassword(value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  if (!setter) throw new Error('Native input setter missing');
  const input = container.querySelector('input[autocomplete="new-password"]');
  expect(input).not.toBeNull();
  await act(async () => {
    setter.call(input, value);
    input?.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

async function focusNewPassword() {
  const input = container.querySelector<HTMLInputElement>('input[autocomplete="new-password"]');
  expect(input).not.toBeNull();
  await act(async () => input?.focus());
  await act(async () => await vi.dynamicImportSettled());
}

async function mountPasswordReset() {
  fixture.query = 'mode=resetPassword&oobCode=fixture';
  window.history.replaceState(null, '', '/zh-CN/verify-email?' + fixture.query);
  fixture.verifyPasswordResetCode.mockResolvedValueOnce('fixture@example.test');
  await act(async () => root.render(<FirebaseAuthRoute route="verify" />));
  await act(async () => await vi.dynamicImportSettled());
  await vi.waitFor(() =>
    expect(container.querySelector('input[autocomplete="new-password"]')).not.toBeNull(),
  );
}
async function blurResetPasswordIntoPage() {
  const sink = document.createElement('input');
  container.append(sink);
  await act(async () => sink.focus());
  sink.remove();
}

it('keeps the password checklist from moving the submit button during a click', async () => {
  await mountPasswordReset();
  await focusNewPassword();
  await enterPassword('FixturePassword12!');
  const submit = container.querySelector<HTMLButtonElement>('button[type=submit]');
  await act(async () => submit?.focus());
  expect(container.querySelector('[data-password-rule="local"]')).not.toBeNull();
  await blurResetPasswordIntoPage();
  expect(container.querySelector('[data-password-rule="local"]')).toBeNull();
});

it('renders an updating checklist from the provider policy on new-password fields only', async () => {
  fixture.validatePassword.mockImplementation(async (_auth: unknown, value: string) => ({
    passwordPolicy: { customStrengthOptions: { minPasswordLength: 10 } },
    meetsMinPasswordLength: value.length >= 10,
    containsUppercaseLetter: /[A-Z]/.test(value),
    containsLowercaseLetter: /[a-z]/.test(value),
    containsNumericCharacter: /[0-9]/.test(value),
    containsNonAlphanumericCharacter: value.includes('!'),
  }));
  await mountPasswordReset();
  expect(container.querySelector('[data-password-rule]')).toBeNull();
  expect(fixture.validatePassword).not.toHaveBeenCalled();
  await focusNewPassword();
  expect(container.querySelector('input[aria-describedby]')).not.toBeNull();
  expect(
    container.querySelector('[data-password-rule="special"]')?.getAttribute('data-state'),
  ).toBe('pending');
  await enterPassword('Study123456');
  expect(
    container.querySelector('[data-password-rule="special"]')?.getAttribute('data-state'),
  ).toBe('missing');
  await enterPassword('Study123456!');
  expect(
    container.querySelector('[data-password-rule="special"]')?.getAttribute('data-state'),
  ).toBe('met');
  await blurResetPasswordIntoPage();
  expect(container.querySelector('[data-password-rule]')).toBeNull();
  expect(container.querySelector('button[type="submit"]')?.hasAttribute('disabled')).toBe(false);
  fixture.validatePassword.mockClear();
  await mount('login');
  expect(container.querySelector('[data-password-rule]')).toBeNull();
  expect(fixture.validatePassword).not.toHaveBeenCalled();
});

it('keeps local rules on failure and loads the additional rules on the next focus', async () => {
  fixture.validatePassword
    .mockRejectedValueOnce(new Error('temporarily unavailable'))
    .mockResolvedValue({
      passwordPolicy: { customStrengthOptions: { minPasswordLength: 10 } },
      containsUppercaseLetter: false,
    });
  await mountPasswordReset();
  expect(fixture.validatePassword).not.toHaveBeenCalled();
  await focusNewPassword();
  expect(container.querySelector('[data-password-rule="local"]')).not.toBeNull();
  expect(container.querySelector('[data-password-rule="upper"]')).toBeNull();
  expect(container.textContent).not.toContain('policyUnavailable');
  expect(container.querySelector('button[type="submit"]')?.hasAttribute('disabled')).toBe(false);
  await blurResetPasswordIntoPage();
  await focusNewPassword();
  expect(fixture.validatePassword).toHaveBeenCalledTimes(2);
  expect(container.querySelector('[data-password-rule="upper"]')).not.toBeNull();
});

it('keeps the preview offline and explains why account actions do not run', async () => {
  vi.stubEnv('NEXT_PUBLIC_FIREBASE_PROJECT_ID', 'fokuslah-auth-ui-fixture');
  vi.stubEnv('NEXT_PUBLIC_FIREBASE_APP_ID', '1:123:web:abcdef');
  vi.stubEnv('NEXT_PUBLIC_FIREBASE_API_KEY', 'fake-api-key');
  await act(async () => root.render(<FirebaseAuthRoute route="register" />));
  expect(container.querySelector('input[autocomplete="new-password"]')).toBeNull();
  expect(fixture.validatePassword).not.toHaveBeenCalled();
  expect(fixture.returnedUser).not.toHaveBeenCalled();
  const social = [...container.querySelectorAll('button')].find(
    (button) => button.textContent === 'google',
  );
  await act(async () => social?.click());
  expect(container.querySelector('[role=alert]')?.textContent).toBe('credentialErrors.previewOnly');
  expect(fixture.providerRedirect).not.toHaveBeenCalled();
  expect(fixture.post).not.toHaveBeenCalled();
});

it('shows specific guidance when the provider rejects a proposed password', async () => {
  fixture.confirmPasswordReset.mockRejectedValueOnce(
    Object.assign(new Error(), { code: 'auth/password-does-not-meet-requirements' }),
  );
  await mountPasswordReset();
  await enterPassword('FixturePassword12!');
  await act(async () =>
    container
      .querySelector('form')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })),
  );
  expect(container.querySelector('[role=alert]')?.textContent).toBe('passwordRules.policyRejected');
  expect(fixture.signIn).not.toHaveBeenCalled();
});

it('regression: a new password rejection retries the failed provider policy lookup', async () => {
  fixture.validatePassword.mockRejectedValueOnce(new Error('temporary failure')).mockResolvedValue({
    passwordPolicy: { customStrengthOptions: { minPasswordLength: 10 } },
    containsUppercaseLetter: false,
  });
  fixture.confirmPasswordReset.mockRejectedValueOnce(
    Object.assign(new Error(), { code: 'auth/password-does-not-meet-requirements' }),
  );
  await mountPasswordReset();
  await focusNewPassword();
  expect(container.textContent).toContain('passwordRules.localTitle');
  await enterPassword('study123456');
  const form = container.querySelector('form');
  await act(async () => form?.dispatchEvent(new Event('submit', { bubbles: true })));
  await vi.waitFor(() => expect(container.textContent).toContain('passwordRules.title'));
  expect(container.querySelector('[data-password-rule="upper"]')?.getAttribute('data-state')).toBe(
    'missing',
  );
});

it('shows the checklist on the app-owned password reset action, but not email verification', async () => {
  fixture.query = 'mode=resetPassword&oobCode=fixture';
  window.history.replaceState(null, '', '/zh-CN/verify-email?' + fixture.query);
  const validation = Promise.withResolvers<string>();
  fixture.verifyPasswordResetCode.mockReturnValueOnce(validation.promise);
  await act(async () => root.render(<FirebaseAuthRoute route="verify" />));
  await act(async () => await vi.dynamicImportSettled());
  expect(container.querySelector('input[type=password]')).toBeNull();
  await act(async () => validation.resolve('fixture@example.test'));
  expect(container.querySelector('[data-password-rule]')).toBeNull();
  await focusNewPassword();
  expect(
    container.querySelector('input[autocomplete="new-password"][aria-describedby]'),
  ).not.toBeNull();
  expect(container.querySelector('[data-password-rule="local"]')).not.toBeNull();
  fixture.query = 'mode=verifyEmail&oobCode=fixture';
  await act(async () => root.render(<FirebaseAuthRoute route="verify" />));
  expect(container.querySelector('[data-password-rule]')).toBeNull();
});

it.each(['login', 'forgot'] as const)(
  'retains the legacy %s form only while Web Firebase Auth is off (CR-0037)',
  async (route) => {
    fixture.query = 'legacy=1';
    await act(async () => root.render(<FirebaseAuthRoute route={route} />));
    expect(container.querySelector(`[data-testid="legacy-${route}"]`)).toBeNull();

    vi.stubEnv('NEXT_PUBLIC_FEATURE_FIREBASE_AUTH', 'false');
    await act(async () => root.render(<FirebaseAuthRoute route={route} />));
    expect(container.querySelector(`[data-testid="legacy-${route}"]`)).not.toBeNull();
  },
);

it.each([undefined, 'auth/user-not-found', 'auth/user-disabled'])(
  'shows the same reset request notice and a boxed sign-in link: %s',
  async (code) => {
    if (code)
      fixture.sendPasswordResetEmail.mockRejectedValueOnce(Object.assign(new Error(), { code }));
    await act(async () => root.render(<FirebaseAuthRoute route="forgot" />));
    const email = container.querySelector<HTMLInputElement>('input[type=email]');
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    await act(async () => {
      set?.call(email, 'fixture@example.test');
      email?.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () =>
      container.querySelector<HTMLButtonElement>('button[type=submit]')?.click(),
    );
    expect(fixture.sendPasswordResetEmail).toHaveBeenCalledOnce();
    expect(container.querySelector('[role=status]')?.textContent).toBe('resetSent');
    expect(container.querySelector('[role=alert]')).toBeNull();
    expect(container.querySelector('a[href="/login"]')?.classList.contains('border')).toBe(true);
  },
);

it.each(['login', 'register'] as const)(
  'explains the sign-in method conflict when a provider returns to %s',
  async (route) => {
    vi.stubEnv('NEXT_PUBLIC_FEATURE_FIREBASE_ACCOUNT_LINKING', 'true');
    fixture.returnedUser.mockRejectedValueOnce(
      Object.assign(new Error(), { code: 'auth/account-exists-with-different-credential' }),
    );
    await mount(route);
    expect(container.querySelector('[role=alert]')?.textContent).toBe('accountSignInConflict');
    expect(container.querySelector('a[href*="legacy=1"]')).toBeNull();
    expect(fixture.post).not.toHaveBeenCalled();
    expect(fixture.session).not.toHaveBeenCalled();
  },
);

it('uses a sign-in-specific fallback for an unknown provider failure', async () => {
  fixture.returnedUser.mockRejectedValueOnce(
    Object.assign(new Error(), { code: 'auth/unknown-provider-error' }),
  );
  await mount('login');
  expect(container.querySelector('[role=alert]')?.textContent).toBe(
    'credentialErrors.signInFailed',
  );
});

async function fillSetupName(name = 'Fixture Student') {
  const input = container.querySelector<HTMLInputElement>('input[autocomplete="nickname"]');
  expect(input).not.toBeNull();
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  await act(async () => {
    setter?.call(input, name);
    input?.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

async function acceptSetupTerms() {
  const toggle = container.querySelector<HTMLElement>('[role="checkbox"]');
  expect(toggle).not.toBeNull();
  await act(async () => toggle?.click());
}

async function submitExistingFirebasePassword({
  password = 'testPassword12',
  waitForResult = true,
} = {}) {
  await mount('login');
  fixture.useFirebasePasswordFallback = true;
  const choice = [...container.querySelectorAll('button')].find(
    (button) => button.textContent === 'existingPassword',
  );
  expect(choice).toBeDefined();
  await act(async () => choice?.click());
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  if (!set) throw new Error('Native input setter missing');
  for (const [type, value] of [
    ['email', 'student@example.test'],
    ['password', password],
  ]) {
    const field = container.querySelector<HTMLInputElement>(`input[type="${type}"]`);
    if (!field) throw new Error('Legacy sign-in field missing');
    await act(async () => {
      set.call(field, value);
      field.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }
  await act(async () => {
    container
      .querySelector('form')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    if (waitForResult) await vi.dynamicImportSettled();
  });
}

it('ignores the retired emailed sign-in switch on the token form', async () => {
  vi.stubEnv('NEXT_PUBLIC_FEATURE_FIREBASE_EMAIL_SIGN_IN', 'true');
  await mount('login');
  expect(container.querySelector('input[type="email"]')).not.toBeNull();
  expect(container.querySelector('input[minlength="43"]')).not.toBeNull();
  expect(fixture.post).not.toHaveBeenCalled();
});

it('keeps both providers and an explicit existing-password fallback on Login', async () => {
  await mount('login');
  const buttons = [...container.querySelectorAll('button')].map((button) => button.textContent);
  expect(buttons).toEqual(expect.arrayContaining(['google', 'github', 'existingPassword']));
  expect(container.querySelector('a[href="/forgot-password"]')).toBeNull();
  await act(async () =>
    [...container.querySelectorAll('button')]
      .find((button) => button.textContent === 'existingPassword')
      ?.click(),
  );
  expect(container.querySelector('a[href="/forgot-password"]')).not.toBeNull();
  expect(container.querySelector('input[minlength="43"]')).toBeNull();
});

it('never exposes password registration even when the Firebase broker is off', async () => {
  vi.stubEnv('NEXT_PUBLIC_FEATURE_FIREBASE_AUTH', 'false');
  await act(async () => root.render(<FirebaseAuthRoute route="register" />));
  expect(container.querySelector('input[type="password"]')).toBeNull();
  expect(container.querySelector('form')).toBeNull();
  await act(async () => root.render(<FirebaseAuthRoute route="login" />));
  expect(container.querySelector('[data-testid="legacy-login"]')).not.toBeNull();
});

it('does not create or email an account from a bare registration visit', async () => {
  vi.stubEnv('NEXT_PUBLIC_FEATURE_FIREBASE_EMAIL_SIGN_IN', 'true');
  await mount('register');
  expect(container.querySelector('form')).toBeNull();
  expect(fixture.createUser).not.toHaveBeenCalled();
  expect(fixture.sendEmailVerification).not.toHaveBeenCalled();
  expect(fixture.post).not.toHaveBeenCalled();
});

it('does not start mailbox password setup after a rejected legacy password', async () => {
  vi.stubEnv('NEXT_PUBLIC_FEATURE_FIREBASE_MAILBOX_LINKING', 'true');
  fixture.signIn.mockRejectedValueOnce(
    Object.assign(new Error(), { code: 'auth/invalid-credential' }),
  );
  await submitExistingFirebasePassword();
  expect(fixture.signIn).toHaveBeenCalledOnce();
  expect(fixture.post).not.toHaveBeenCalled();
  expect(fixture.session).not.toHaveBeenCalled();
  expect(container.querySelector('[role=alert]')?.textContent).toBe(
    'credentialErrors.invalidCredential',
  );
});

it('verified legacy password without an app account never opens signup setup', async () => {
  fixture.signIn.mockResolvedValueOnce({
    user: { emailVerified: true, getIdToken: async () => 'fixture-id' },
  });
  brokerError('AUTH_FIREBASE_SIGNUP_REQUIRED');
  await submitExistingFirebasePassword();
  expect(fixture.post).toHaveBeenCalledExactlyOnceWith('/auth/firebase', {
    body: { intent: 'LOGIN', idToken: 'fixture-id' },
  });
  expect(container.querySelector('[role="checkbox"]')).toBeNull();
  expect(fixture.session).not.toHaveBeenCalled();
  expect(fixture.signOut).toHaveBeenCalledTimes(1);
});

it('still requires Terms after a new social identity returns', async () => {
  githubReturn();
  brokerError('AUTH_FIREBASE_SIGNUP_REQUIRED');
  await mount('register');
  expect(fixture.post.mock.calls[0]?.[1].body).toMatchObject({ intent: 'LOGIN' });
  expect(container.querySelector<HTMLElement>('[role="checkbox"]')?.getAttribute('aria-checked')).toBe('false');
  expect(container.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBe(true);
  expect(fixture.session).not.toHaveBeenCalled();
});

it('does not try a password or email path after a provider network failure', async () => {
  fixture.providerRedirect.mockRejectedValueOnce(
    Object.assign(new Error(), { code: 'auth/network-request-failed' }),
  );
  await mount('register');
  await act(async () =>
    [...container.querySelectorAll('button')]
      .find((button) => button.textContent === 'google')
      ?.click(),
  );
  expect(fixture.providerRedirect).toHaveBeenCalledWith('google');
  expect(fixture.createUser).not.toHaveBeenCalled();
  expect(fixture.signIn).not.toHaveBeenCalled();
  expect(fixture.post).not.toHaveBeenCalled();
});

it('legacy unverified identity receives verification without exchanging it', async () => {
  const user = {
    uid: 'pending',
    emailVerified: false,
    reload: async () => undefined,
    getIdToken: async () => 'fixture-id',
  };
  fixture.signIn.mockResolvedValueOnce({ user });
  await submitExistingFirebasePassword();
  expect(fixture.sendEmailVerification).toHaveBeenCalledOnce();
  expect(container.querySelector('[role=status]')?.textContent).toBe('waitingForVerification');
  expect(fixture.createUser).not.toHaveBeenCalled();
  expect(fixture.post).not.toHaveBeenCalled();
});

it('existing unverified password user receives an account verification link without signup terms', async () => {
  fixture.signIn.mockResolvedValueOnce({
    user: { uid: 'pending', emailVerified: false, getIdToken: async () => 'fixture-id' },
  });
  await submitExistingFirebasePassword();
  expect(fixture.sendEmailVerification).toHaveBeenCalledOnce();
  expect(fixture.post).not.toHaveBeenCalled();
  expect(container.querySelector('[role="checkbox"]')).toBeNull();
});

it('continues to sign in an existing Firebase password account without signup terms', async () => {
  fixture.signIn.mockResolvedValueOnce({
    user: { emailVerified: true, getIdToken: async () => 'fixture-id' },
  });
  fixture.post.mockResolvedValueOnce({
    data: {
      accessToken: 'fixture-token',
      accessTokenExpiresAt: '2026-12-04T12:00:00Z',
      user: { id: 'fixture-user', status: 'ACTIVE', onboarding: { completed: true } },
    },
  });
  await submitExistingFirebasePassword({ password: 'existing' });
  expect(fixture.createUser).not.toHaveBeenCalled();
  expect(fixture.signIn).toHaveBeenCalledOnce();
  expect(fixture.post).toHaveBeenCalledExactlyOnceWith('/auth/firebase', {
    body: { intent: 'LOGIN', idToken: 'fixture-id' },
  });
  expect(fixture.replace).toHaveBeenCalledWith('/dashboard');
});

it('rejects a wrong existing password without disclosing a signup collision', async () => {
  fixture.signIn.mockRejectedValueOnce(Object.assign(new Error(), { code: 'auth/wrong-password' }));
  await submitExistingFirebasePassword();
  expect(container.querySelector('[role=alert]')?.textContent).toBe(
    'credentialErrors.invalidCredential',
  );
  expect(fixture.createUser).not.toHaveBeenCalled();
  expect(fixture.post).not.toHaveBeenCalled();
  expect(fixture.session).not.toHaveBeenCalled();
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
  expect(container.querySelector('h1')?.textContent).toBe('finishAccountSetup');
  const terms = container.querySelector<HTMLElement>('[role="checkbox"]')!;
  const submit = container.querySelector<HTMLButtonElement>('button[type=submit]')!;
  expect(terms.getAttribute('aria-checked')).toBe('false');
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
  await fillSetupName();
  expect(submit.disabled).toBe(false);
  await act(async () => submit.click());
  expect(fixture.post).toHaveBeenCalledTimes(2);
  expect(fixture.post).toHaveBeenLastCalledWith('/auth/firebase', {
    body: expect.objectContaining({
      intent: 'SIGNUP',
      idToken: 'fixture-id',
      githubAccessToken: 'fixture-proof',
      acceptTerms: true,
      termsVersion: TERMS_VERSION,
      locale: 'zh-CN',
    }),
  });
  expect(fixture.signOut).toHaveBeenCalledTimes(1);
  expect(fixture.post.mock.lastCall?.[1].body.displayName).toBe('Fixture Student');
  expect(fixture.replace).toHaveBeenCalledWith('/onboarding');
});

it('opens the Terms form on a register return only after LOGIN reports signup required', async () => {
  githubReturn();
  brokerError('AUTH_FIREBASE_SIGNUP_REQUIRED');
  await mount('register');
  expect(container.querySelector('h1')?.textContent).toBe('finishAccountSetup');
  expect(container.querySelector<HTMLElement>('[role="checkbox"]')?.getAttribute('aria-checked')).toBe('false');
  expect(fixture.post).toHaveBeenCalledExactlyOnceWith('/auth/firebase', {
    body: { intent: 'LOGIN', idToken: 'fixture-id', githubAccessToken: 'fixture-proof' },
  });
});

it('ignores a late OAuth broker reply after the user leaves signup', async () => {
  githubReturn();
  const reply = Promise.withResolvers<unknown>();
  fixture.post.mockReturnValueOnce(reply.promise);
  await mount('register');
  expect(fixture.post).toHaveBeenCalledOnce();
  await act(async () => root.render(null));
  await act(async () =>
    reply.resolve({
      error: {
        error: { code: 'AUTH_FIREBASE_SIGNUP_REQUIRED', message: 'fixture', requestId: 'fixture' },
      },
    }),
  );
  expect(fixture.signOut).toHaveBeenCalledExactlyOnceWith(fixture.auth);
  expect(fixture.session).not.toHaveBeenCalled();
  expect(container.querySelector('form')).toBeNull();
});

it('regression: omits the redundant sign-in link on signup confirmation only (CR-0030)', async () => {
  githubReturn();
  brokerError('AUTH_FIREBASE_SIGNUP_REQUIRED');
  await mount('register');

  expect(container.querySelector('[role="checkbox"]')).not.toBeNull();
  expect(container.querySelector('a[href="/login"]')).toBeNull();
});

it('regression: holds signup progress until the onboarding transition (CR-0030)', async () => {
  githubReturn();
  brokerError('AUTH_FIREBASE_SIGNUP_REQUIRED');
  await mount('login');
  const result = Promise.withResolvers<typeof authenticated>();
  fixture.post.mockReturnValueOnce(result.promise);
  const terms = container.querySelector<HTMLElement>('[role="checkbox"]');
  const submit = container.querySelector<HTMLButtonElement>('button[type=submit]');
  expect(terms).not.toBeNull();
  expect(submit).not.toBeNull();

  await act(async () => terms?.click());
  await fillSetupName();
  await act(async () => submit?.click());

  expect(container.querySelector('[role=status]')?.textContent).toBe('creatingAccount');
  expect(container.querySelector('form')).toBeNull();
  await act(async () =>
    result.resolve({
      data: {
        ...authenticated.data,
        user: { ...authenticated.data.user, onboarding: { completed: false } },
      },
    }),
  );
  expect(fixture.replace).toHaveBeenCalledWith('/onboarding');
  expect(container.querySelector('[role=status]')?.textContent).toBe('creatingAccount');
  expect(container.querySelector('form')).toBeNull();
});

it('keeps verification email when the GitHub proof is rejected', async () => {
  githubReturn();
  brokerError('AUTH_EMAIL_NOT_VERIFIED');
  await mount('login');
  expect(container.querySelector('[role=status]')?.textContent).toBe('waitingForVerification');
  expect(fixture.sendEmailVerification).toHaveBeenCalledTimes(1);
  expect(fixture.post).toHaveBeenCalledTimes(1);
  expect(fixture.session).not.toHaveBeenCalled();
});

it('keeps GitHub proof for a signup retry after a transient failure', async () => {
  githubReturn();
  brokerError('AUTH_FIREBASE_SIGNUP_REQUIRED');
  fixture.post.mockRejectedValueOnce(new TypeError('network unavailable')).mockResolvedValueOnce({
    data: {
      accessToken: 'fixture-app-token',
      accessTokenExpiresAt: '2026-12-04T12:00:00Z',
      user: { id: 'fixture-user', status: 'ACTIVE', onboarding: { completed: false } },
    },
  });
  await mount('register');
  const terms = container.querySelector<HTMLElement>('[role="checkbox"]')!;
  const submit = container.querySelector<HTMLButtonElement>('button[type=submit]')!;
  await act(async () => terms.click());
  await fillSetupName();
  await act(async () => submit.click());
  expect(container.querySelector('[role=alert]')?.textContent).toBe(
    'credentialErrors.signupFailed',
  );
  expect(container.querySelector<HTMLElement>('[role="checkbox"]')?.getAttribute('aria-checked')).toBe('true');
  const retry = container.querySelector<HTMLButtonElement>('button[type=submit]');
  expect(retry?.disabled).toBe(false);
  await act(async () => retry?.click());
  expect(fixture.post).toHaveBeenCalledTimes(3);
  for (const [, request] of fixture.post.mock.calls.slice(1)) {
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
  expect(container.querySelector('[role="checkbox"]')).toBeNull();
  expect(container.querySelector('h1')?.textContent).toBe('loginTitle');
  expect(fixture.post).toHaveBeenCalledTimes(1);
  expect(fixture.session).toHaveBeenCalledWith(expect.objectContaining({ userId: 'fixture-user' }));
  expect(fixture.replace).toHaveBeenCalledWith('/dashboard');
});

it('does not switch from login into signup on an email collision', async () => {
  githubReturn();
  brokerError('AUTH_EMAIL_TAKEN');
  await mount('login');
  expect(container.querySelector('h1')?.textContent).toBe('loginTitle');
  expect(container.querySelector('[role=alert]')?.textContent).toBe('credentialErrors.emailTaken');
  expect(fixture.post).toHaveBeenCalledTimes(1);
  expect(fixture.signOut).toHaveBeenCalledTimes(1);
  expect(fixture.session).not.toHaveBeenCalled();
});

it('requires verification and does not exchange GitHub proof with its feature disabled', async () => {
  vi.stubEnv('NEXT_PUBLIC_FIREBASE_GITHUB_EMAIL_PROOF', 'false');
  githubReturn();
  await mount('login');
  expect(fixture.sendEmailVerification).toHaveBeenCalledOnce();
  expect(fixture.post).not.toHaveBeenCalled();
});

function socialReturn(provider: 'google' | 'github') {
  if (provider === 'github') {
    githubReturn();
  } else {
    fixture.returnedUser.mockResolvedValue({
      providerId: 'google.com',
      user: {
        emailVerified: true,
        displayName: null,
        email: 'focus.student@example.test',
        getIdToken: async () => 'fixture-id',
      },
    });
  }
}

const authenticated = {
  data: {
    accessToken: 'fixture-app-token',
    accessTokenExpiresAt: '2026-12-04T12:00:00Z',
    user: { id: 'fixture-user', status: 'ACTIVE', onboarding: { completed: true } },
  },
};

it.each(['google', 'github'] as const)(
  'requires fresh name and Terms for %s even with legacy pre-redirect consent',
  async (provider) => {
    socialReturn(provider);
    rememberSocialSignup(provider, true);
    brokerError('AUTH_FIREBASE_SIGNUP_REQUIRED');
    fixture.post.mockResolvedValueOnce(authenticated);
    await mount('register');
    expect(fixture.post.mock.calls.map(([, request]) => request.body.intent)).toEqual(['LOGIN']);
    expect(container.querySelector<HTMLElement>('[role="checkbox"]')?.getAttribute('aria-checked')).toBe('false');
    await fillSetupName();
    expect(container.querySelector<HTMLButtonElement>('button[type=submit]')?.disabled).toBe(true);
    await acceptSetupTerms();
    await act(async () =>
      container.querySelector<HTMLButtonElement>('button[type=submit]')?.click(),
    );
    expect(fixture.post.mock.calls.map(([, request]) => request.body.intent)).toEqual([
      'LOGIN',
      'SIGNUP',
    ]);
    expect(fixture.post).toHaveBeenLastCalledWith('/auth/firebase', {
      body: expect.objectContaining({
        acceptTerms: true,
        termsVersion: TERMS_VERSION,
      }),
    });
    expect(fixture.post.mock.lastCall?.[1].body.displayName).toBe('Fixture Student');
    expect(takeSocialSignup(provider)).toBe(false);
  },
);

it.each(['google', 'github'] as const)(
  'requires unchecked confirmation on %s return without consent',
  async (provider) => {
    socialReturn(provider);
    brokerError('AUTH_FIREBASE_SIGNUP_REQUIRED');
    await mount('login');
    expect(container.querySelector<HTMLElement>('[role="checkbox"]')?.getAttribute('aria-checked')).toBe(
      'false',
    );
    expect(container.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBe(
      true,
    );
    expect(fixture.post).toHaveBeenCalledOnce();
  },
);

it.each(['google', 'github'] as const)(
  'logs a returning %s user in directly from register',
  async (provider) => {
    socialReturn(provider);
    fixture.post.mockResolvedValueOnce(authenticated);
    await mount('register');
    expect(fixture.post.mock.calls.map(([, request]) => request.body.intent)).toEqual(['LOGIN']);
    expect(fixture.replace).toHaveBeenCalledWith('/dashboard');
  },
);

it('holds the dedicated OAuth status and clears the marker on cancellation', async () => {
  const pending = Promise.withResolvers<null>();
  rememberOAuthReturn('github');
  fixture.returnedUser.mockReturnValueOnce(pending.promise);
  await mount('login');
  expect(container.querySelector('[role=status]')?.textContent).toBe('signingIn');
  expect(container.querySelector('form')).toBeNull();
  await act(async () => pending.resolve(null));
  expect(hasOAuthReturn()).toBe(false);
  expect(container.querySelector('form')).not.toBeNull();
});

it('existing password verification on focus signs in without creating an account', async () => {
  const user = {
    uid: 'pending',
    emailVerified: false,
    reload: vi.fn().mockResolvedValue(undefined),
    getIdToken: vi.fn().mockResolvedValue('fixture-id'),
  };
  fixture.signIn.mockResolvedValueOnce({ user });
  await submitExistingFirebasePassword();
  expect(readPendingVerification()).toMatchObject({ uid: 'pending' });
  expect(readPendingVerification()).not.toHaveProperty('signup');
  user.reload.mockImplementation(async () => {
    user.emailVerified = true;
  });
  fixture.post.mockResolvedValueOnce(authenticated);
  await act(async () => window.dispatchEvent(new Event('focus')));
  expect(user.getIdToken).toHaveBeenCalledWith(true);
  expect(fixture.post).toHaveBeenCalledExactlyOnceWith('/auth/firebase', {
    signal: expect.any(AbortSignal),
    body: { intent: 'LOGIN', idToken: 'fixture-id' },
  });
  expect(fixture.signOut).toHaveBeenCalledOnce();
  expect(readPendingVerification()).toBeUndefined();
  expect(fixture.createUser).not.toHaveBeenCalled();
});

it('ignores a stale auth cookie after server confirmation without reusing another account', async () => {
  document.cookie = 'fk_auth=1; path=/';
  const user = {
    uid: 'pending',
    emailVerified: false,
    reload: vi.fn().mockResolvedValue(undefined),
    getIdToken: vi.fn().mockResolvedValue('fixture-id'),
  };
  fixture.auth.currentUser = user;
  fixture.signIn.mockResolvedValueOnce({ user });
  await submitExistingFirebasePassword();
  user.reload.mockImplementation(async () => {
    user.emailVerified = true;
  });
  fixture.post
    .mockResolvedValueOnce({ response: { status: 401 } })
    .mockResolvedValueOnce(authenticated);
  await act(async () => window.dispatchEvent(new Event('focus')));
  expect(fixture.post.mock.calls.map(([path]) => path)).toEqual([
    '/auth/refresh',
    '/auth/firebase',
  ]);
  expect(readPendingVerification()).toBeUndefined();
});

it('does not exchange while a duplicate tab holds the email verification lock', async () => {
  const request = vi.fn(
    async (_name: string, _options: unknown, callback: (lock: null) => unknown) => callback(null),
  );
  Object.defineProperty(navigator, 'locks', { configurable: true, value: { request } });
  const user = {
    uid: 'pending',
    emailVerified: false,
    reload: vi.fn().mockResolvedValue(undefined),
    getIdToken: vi.fn().mockResolvedValue('fixture-id'),
  };
  fixture.auth.currentUser = user;
  fixture.signIn.mockResolvedValueOnce({ user });
  await submitExistingFirebasePassword();
  user.emailVerified = true;
  await act(async () => window.dispatchEvent(new Event('focus')));
  expect(request).toHaveBeenCalledWith(
    'fokuslah-verified-email-exchange',
    { ifAvailable: true },
    expect.any(Function),
  );
  expect(fixture.post).not.toHaveBeenCalled();
});

it('regression: leaving login during legacy verification disarms sign-in (CR-0029)', async () => {
  const user = {
    uid: 'abandoned-signup',
    emailVerified: false,
    reload: vi.fn().mockResolvedValue(undefined),
    getIdToken: vi.fn().mockResolvedValue('fixture-id'),
  };
  const create = Promise.withResolvers<{ user: typeof user }>();
  fixture.signIn.mockReturnValueOnce(create.promise);
  window.history.replaceState(null, '', '/zh-CN/login');
  await submitExistingFirebasePassword();

  expect(fixture.signIn).toHaveBeenCalledOnce();
  expect(fixture.sendEmailVerification).not.toHaveBeenCalled();
  const login = container.querySelector<HTMLAnchorElement>('a[href="/register"]');
  expect(login).not.toBeNull();

  // The App Router has started navigation but has not changed the URL or unmounted yet.
  await act(async () => login?.click());
  expect(window.location.pathname).toBe('/zh-CN/login');
  await act(async () => {
    fixture.auth.currentUser = user;
    create.resolve({ user });
  });

  expect(fixture.sendEmailVerification).not.toHaveBeenCalled();
  expect(readPendingVerification()).toBeUndefined();
  expect(container.textContent).not.toContain('verificationSent');
  expect(fixture.signOut).toHaveBeenCalledExactlyOnceWith(fixture.auth);
  expect(fixture.post).not.toHaveBeenCalled();
});

it.each(['navigation starts', 'route changes'] as const)(
  'regression: leaving legacy login before the verification email resolves disarms auto-login (CR-0029, %s)',
  async (navigation) => {
    const send = Promise.withResolvers<undefined>();
    const user = {
      uid: 'pending',
      emailVerified: false,
      reload: vi.fn().mockResolvedValue(undefined),
      getIdToken: vi.fn().mockResolvedValue('fixture-id'),
    };
    fixture.auth.currentUser = user;
    fixture.signIn.mockResolvedValueOnce({ user });
    fixture.sendEmailVerification.mockReturnValueOnce(send.promise);
    window.history.replaceState(null, '', '/zh-CN/login');
    await submitExistingFirebasePassword();
    expect(fixture.sendEmailVerification).toHaveBeenCalledOnce();
    expect(readPendingVerification()).toBeUndefined();
    expect(container.querySelector('a[href="/register"]')).not.toBeNull();

    await act(async () => {
      if (navigation === 'navigation starts') {
        container.querySelector<HTMLAnchorElement>('a[href="/register"]')?.click();
      } else {
        window.history.pushState(null, '', '/zh-CN/register');
        root.render(<FirebaseAuthRoute route="register" />);
      }
    });
    await act(async () => send.resolve(undefined));

    expect(readPendingVerification()).toBeUndefined();
    expect(fixture.signOut).toHaveBeenCalledExactlyOnceWith(fixture.auth);
    expect(fixture.post).not.toHaveBeenCalled();
  },
);

it('clears a waiting legacy verification when the browser navigates back to an unrelated route', async () => {
  const user = {
    uid: 'pending',
    emailVerified: false,
    reload: vi.fn().mockResolvedValue(undefined),
    getIdToken: vi.fn().mockResolvedValue('fixture-id'),
  };
  fixture.auth.currentUser = user;
  fixture.signIn.mockResolvedValueOnce({ user });
  await submitExistingFirebasePassword();
  await act(async () => {
    history.pushState(null, '', '/en/');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  expect(readPendingVerification()).toBeUndefined();
  expect(fixture.signOut).toHaveBeenCalledOnce();
  expect(fixture.post).not.toHaveBeenCalled();
});

it('regression: disables retries while restoring a provider return (CR-0027)', async () => {
  const pending = Promise.withResolvers<null>();
  rememberOAuthReturn('google');
  fixture.returnedUser.mockReturnValueOnce(pending.promise);
  await mount('register');
  expect(container.querySelector('[role=status]')?.textContent).toBe('signingIn');
  expect(container.querySelector('form')).toBeNull();
  const form = container.querySelector('form');
  await act(async () => form?.dispatchEvent(new Event('submit', { bubbles: true })));
  expect(fixture.createUser).not.toHaveBeenCalled();
  await act(async () => pending.resolve(null));
  expect(
    [...container.querySelectorAll('button')].find((button) => button.textContent === 'google')
      ?.disabled,
  ).toBe(false);
});

it('regression: a stale pre-redirect consent never triggers automatic signup', async () => {
  const pending = Promise.withResolvers<typeof authenticated>();
  socialReturn('google');
  rememberSocialSignup('google', true);
  brokerError('AUTH_FIREBASE_SIGNUP_REQUIRED');
  fixture.post.mockReturnValueOnce(pending.promise);
  await mount('register');
  expect(fixture.post.mock.calls.map(([, request]) => request.body.intent)).toEqual(['LOGIN']);
  await act(async () =>
    container.querySelector('form')?.dispatchEvent(new Event('submit', { bubbles: true })),
  );
  expect(fixture.post).toHaveBeenCalledTimes(1);
  await fillSetupName();
  await acceptSetupTerms();
  await act(async () => container.querySelector<HTMLButtonElement>('button[type=submit]')?.click());
  expect(container.querySelector('form')).toBeNull();
  await act(async () => pending.resolve(authenticated));
  expect(fixture.post).toHaveBeenCalledTimes(2);
});

it('starts the provider redirect without capturing Terms on registration', async () => {
  await mount('register');
  expect(container.querySelector('[role="checkbox"]')).toBeNull();
  const signup = [...container.querySelectorAll('button')].find(
    (button) => button.textContent === 'google',
  );
  await act(async () => signup?.click());
  expect(fixture.providerRedirect).toHaveBeenCalledWith('google');
  expect(takeSocialSignup('google')).toBe(false);
});

it('ignores pre-redirect signup consent when a new identity returns to login', async () => {
  socialReturn('google');
  rememberSocialSignup('google', true);
  brokerError('AUTH_FIREBASE_SIGNUP_REQUIRED');
  await mount('login');
  expect(container.querySelector<HTMLElement>('[role="checkbox"]')?.getAttribute('aria-checked')).toBe('false');
  expect(fixture.post).toHaveBeenCalledOnce();
  expect(takeSocialSignup('google')).toBe(false);
});

it('lets the password toggle preserve the current password value', async () => {
  await mount('login');
  const toggle = container.querySelector<HTMLButtonElement>('[aria-label="showPassword"]')!;
  const input = document.getElementById(
    toggle.getAttribute('aria-controls') ?? '',
  ) as HTMLInputElement;
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  if (!setter) throw new Error('Native input setter missing');
  await act(async () => {
    setter.call(input, 'private test value');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  expect(toggle.type).toBe('button');
  await act(async () => toggle.click());
  expect(input.type).toBe('text');
  expect(input.value).toBe('private test value');
  expect(toggle.getAttribute('aria-label')).toBe('hidePassword');
  await act(async () => toggle.click());
  expect(input.type).toBe('password');
});

it('discards intent from a different provider and never reuses it', () => {
  rememberSocialSignup('github', true);
  expect(takeSocialSignup('google')).toBe(false);
  expect(takeSocialSignup('github')).toBe(false);
});

it('discards consent from a different redirect attempt for the same provider', async () => {
  socialReturn('google');
  rememberSocialSignup('google', true);
  window.history.replaceState(null, '', '/register?signupAttempt=other-attempt');
  brokerError('AUTH_FIREBASE_SIGNUP_REQUIRED');
  await mount('register');
  expect(fixture.post).toHaveBeenCalledTimes(1);
  expect(container.querySelector<HTMLElement>('[role="checkbox"]')?.getAttribute('aria-checked')).toBe('false');
  expect(window.location.search).toBe('');
});

it('clears the old attempt on a failed redirect', async () => {
  rememberSocialSignup('google', true);
  fixture.returnedUser.mockRejectedValueOnce(new Error('fixture redirect failure'));
  await mount('register');
  expect(window.location.search).toBe('');
  expect(sessionStorage.getItem('fokuslah-social-signup-intent')).toBeNull();
});

it('discards a consent record after five minutes', () => {
  const time = vi.spyOn(Date, 'now').mockReturnValue(1000);
  try {
    rememberSocialSignup('google', true);
    time.mockReturnValue(301_000);
    expect(takeSocialSignup('google')).toBe(false);
  } finally {
    time.mockRestore();
  }
});

it.each([
  ['auth/wrong-password', 'invalidCredential'],
  ['auth/invalid-credential', 'invalidCredential'],
  ['auth/user-not-found', 'invalidCredential'],
  ['auth/invalid-email', 'invalidEmail'],
  ['auth/network-request-failed', 'network'],
  ['auth/invalid-api-key', 'configuration'],
  ['auth/operation-not-allowed', 'methodUnavailable'],
  ['auth/too-many-requests', 'rateLimited'],
  ['auth/email-already-in-use', 'emailTaken'],
  ['429', 'rateLimited'],
])('renders a specific alert for %s without showing provider internals', async (code, expected) => {
  fixture.returnedUser.mockRejectedValueOnce(
    code === '429' ? { status: 429 } : Object.assign(new Error('internal details'), { code }),
  );
  await mount('login');
  const alert = container.querySelector('[role="alert"]');
  expect(alert?.textContent).toBe('credentialErrors.' + expected);
  expect(alert?.querySelector('[class~="icon-[tabler--alert-triangle]"]')).not.toBeNull();
});

it('CR-0046 posts the token directly without requesting an email link', async () => {
  vi.stubEnv('NEXT_PUBLIC_FEATURE_FIREBASE_EMAIL_SIGN_IN', 'true');
  const token = 'a'.repeat(43);
  fixture.post.mockResolvedValueOnce({
    data: {
      accessToken: 'access',
      accessTokenExpiresAt: '2026-12-07T12:00:00Z',
      user: { id: 'owner', onboarding: { completed: true } },
    },
  });
  await mount('login');
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  for (const [type, value] of [
    ['email', 'student@example.test'],
    ['password', token],
  ]) {
    const input = container.querySelector<HTMLInputElement>(`input[type="${type}"]`);
    if (!input) throw new Error('Missing email or token field');
    await act(async () => {
      set?.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }
  await act(async () => {
    container
      .querySelector('form')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  expect(fixture.post).toHaveBeenCalledExactlyOnceWith('/auth/login', {
    body: { email: 'student@example.test', password: token },
  });
  expect(fixture.signIn).not.toHaveBeenCalled();
});

it('CR-0046 offers social signup without rendering email or password inputs', async () => {
  await mount('register');
  expect(container.querySelector('input[type="email"]')).toBeNull();
  expect(container.querySelector('input[type="password"]')).toBeNull();
  expect(container.textContent).toContain('google');
  expect(container.textContent).toContain('github');
});
