import { act, type ComponentProps } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { FirebaseLinking } from './firebase-linking';

const owner = '39c43f44-de54-47dd-9c4f-522e4106c205';
const fixture = vi.hoisted(() => ({
  post: vi.fn(),
  returnedUser: vi.fn(),
  signOut: vi.fn(),
  signInWithPopup: vi.fn(),
  linkWithPopup: vi.fn(),
  signInWithEmailAndPassword: vi.fn(),
  linkWithCredential: vi.fn(),
  signInWithCredential: vi.fn(),
}));

vi.mock('next-intl', () => ({
  useLocale: () => 'en',
  useTranslations: () => (key: string) => key,
}));
vi.mock('@/components/design', () => ({ PillButton: 'button' }));
vi.mock('@/i18n/navigation', () => ({
  Link: (props: ComponentProps<'a'>) => <a {...props} />,
}));
vi.mock('@/lib/api-client', () => ({ api: { POST: fixture.post } }));
vi.mock('@/providers/auth-provider', () => ({
  useAuthStore: (select: (state: { restored: boolean; session: { userId: string } }) => unknown) =>
    select({ restored: true, session: { userId: owner } }),
}));
vi.mock('./firebase-client', () => ({
  openFirebase: async () => ({}),
  returnedUser: fixture.returnedUser,
  clearReturnedUser: vi.fn(),
  sdk: {
    signOut: fixture.signOut,
    signInWithPopup: fixture.signInWithPopup,
    linkWithPopup: fixture.linkWithPopup,
    signInWithEmailAndPassword: fixture.signInWithEmailAndPassword,
    linkWithCredential: fixture.linkWithCredential,
    EmailAuthProvider: { credential: vi.fn() },
    signInWithCredential: fixture.signInWithCredential,
    GoogleAuthProvider: class {
      setCustomParameters = vi.fn();
    },
    GithubAuthProvider: class {
      addScope = vi.fn();
      static credentialFromResult = (result: { accessToken?: string }) =>
        result.accessToken ? { accessToken: result.accessToken } : undefined;
    },
  },
}));

const existingMethods = { legacyPassword: true, firebaseIdentity: false, methods: [] };
let element: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('BroadcastChannel', undefined);
  vi.resetAllMocks();
  fixture.signOut.mockResolvedValue(undefined);
  sessionStorage.clear();
  element = document.createElement('div');
  document.body.append(element);
  root = createRoot(element);
});

afterEach(async () => {
  await act(async () => root.unmount());
  element.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it('shows only progress during a direct connection and still asks for proof when needed', async () => {
  let release: (response: { error: object }) => void = () => undefined;
  fixture.post
    .mockResolvedValueOnce({ data: { ...existingMethods, canUseSessionProof: true } })
    .mockReturnValueOnce(
      new Promise((resolve) => {
        release = resolve;
      }),
    );

  await act(async () => root.render(<FirebaseLinking requestedMethod="github.com" />));
  expect(element.querySelector('[role="status"]')?.textContent).toBe('connecting');
  expect(element.querySelector('h1, form, a')).toBeNull();
  expect(fixture.post).toHaveBeenCalledWith('/auth/firebase/linking/start', {
    body: { method: 'github.com', original: { kind: 'SESSION' } },
  });

  await act(async () => release({ error: {} }));
  expect(element.querySelector('input[autocomplete="current-password"]')).not.toBeNull();
  expect(element.querySelector('select')).toBeNull();
});

it('returns to Account automatically only after a matching provider return and successful completion', async () => {
  const close = vi.spyOn(window, 'close').mockImplementation(() => undefined);
  const navigate = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    expect(this.getAttribute('href')).toBe('/en/settings/account#sign-in-methods');
  });
  const attempt = 'a'.repeat(43);
  sessionStorage.setItem(
    'fk_link_redirect',
    JSON.stringify({ owner, target: 'github.com', attempt, startedAt: Date.now() }),
  );
  fixture.post.mockResolvedValueOnce({ data: existingMethods }).mockResolvedValueOnce({});
  fixture.returnedUser.mockResolvedValue({
    providerId: 'github.com',
    accessToken: 'github-test-proof',
    user: { email: 'owner@example.test', getIdToken: async () => 'local-id-token' },
  });

  await act(async () => root.render(<FirebaseLinking requestedMethod="github.com" />));
  await act(async () => vi.dynamicImportSettled());
  expect(fixture.post).toHaveBeenCalledWith('/auth/firebase/linking/complete', {
    body: { attempt, idToken: 'local-id-token', githubAccessToken: 'github-test-proof' },
  });
  expect(close).toHaveBeenCalledOnce();
  expect(element.querySelector('[role="status"]')?.textContent).toBe('connectedReturning');
  await vi.waitFor(() => expect(navigate).toHaveBeenCalledOnce());
});

it.each(['google.com', 'github.com'] as const)(
  'explains a missing %s redirect result without completing the link',
  async (target) => {
    sessionStorage.setItem(
      'fk_link_redirect',
      JSON.stringify({ owner, target, attempt: 'a'.repeat(43), startedAt: Date.now() }),
    );
    fixture.post.mockResolvedValueOnce({ data: existingMethods });
    fixture.returnedUser.mockResolvedValue(null);

    await act(async () => root.render(<FirebaseLinking requestedMethod={target} />));
    await act(async () => vi.dynamicImportSettled());

    expect(element.querySelector('[role="alert"]')?.textContent).toBe('expired');
    expect(fixture.post).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem('fk_link_redirect')).toBeNull();
  },
);

it('explains a provider account conflict on redirect instead of asking users to check their password', async () => {
  const target = 'google.com';
  sessionStorage.setItem(
    'fk_link_redirect',
    JSON.stringify({ owner, target, attempt: 'a'.repeat(43), startedAt: Date.now() }),
  );
  fixture.post.mockResolvedValueOnce({ data: existingMethods });
  fixture.returnedUser.mockRejectedValue({ code: 'auth/account-exists-with-different-credential' });

  await act(async () => root.render(<FirebaseLinking requestedMethod={target} />));
  await act(async () => vi.dynamicImportSettled());

  expect(element.querySelector('[role="alert"]')?.textContent).toBe('conflict');
  expect(fixture.post).toHaveBeenCalledTimes(1);
});

it.each(['start', 'cancel', 'complete'])(
  'requires fresh original proof and signs out after terminal %s failure',
  async (failure) => {
    const result = {
      accessToken: 'mock-access',
      user: { email: 'owner@example.test', getIdToken: async () => 'mock-id' },
    };
    fixture.post
      .mockResolvedValueOnce({
        data: { legacyPassword: false, firebaseIdentity: true, methods: ['google.com'] },
      })
      .mockResolvedValueOnce(
        failure === 'start' ? { error: {} } : { data: { attempt: 'a'.repeat(43) } },
      )
      .mockRejectedValueOnce(new Error('Request failed'));
    fixture.signInWithPopup.mockResolvedValue(result);
    fixture.signInWithCredential.mockResolvedValue(result);
    if (failure === 'cancel')
      fixture.linkWithPopup.mockRejectedValue({ code: 'auth/popup-closed-by-user' });
    else fixture.linkWithPopup.mockResolvedValue(result);
    await act(async () => root.render(<FirebaseLinking requestedMethod="github.com" />));
    const submit = async () =>
      act(async () =>
        element
          .querySelector('form')
          ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })),
      );
    await submit();
    if (failure !== 'start') await submit();
    expect(fixture.signOut).toHaveBeenCalledOnce();
    expect(element.querySelector('[role="alert"]')?.textContent).toBe('failed');
    expect(element.querySelector('button[type=submit]')?.textContent).toBe('prove');
    fixture.post.mockResolvedValueOnce({ error: {} });
    await submit();
    expect(fixture.signInWithPopup).toHaveBeenCalledTimes(2);
  },
);
it('completes an emulator link without replaying the synthetic OAuth credential', async () => {
  vi.stubEnv('NODE_ENV', 'development');
  vi.stubEnv('NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL', 'http://localhost:9099');
  try {
    const attempt = 'a'.repeat(43);
    const email = 'owner@example.test';
    fixture.post
      .mockResolvedValueOnce({
        data: { legacyPassword: false, firebaseIdentity: true, methods: ['google.com'] },
      })
      .mockResolvedValueOnce({ data: { attempt } })
      .mockResolvedValueOnce({});
    fixture.signInWithPopup.mockResolvedValue({
      user: { email, getIdToken: async () => 'original-id' },
    });
    fixture.linkWithPopup.mockResolvedValue({
      user: { email, getIdToken: async () => 'linked-id' },
    });
    fixture.signInWithCredential.mockRejectedValue(new Error('Not implemented'));
    await act(async () => root.render(<FirebaseLinking />));
    for (let i = 0; i < 2; i += 1) {
      await act(async () => {
        element.querySelector('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      });
    }
    expect(fixture.signInWithCredential).not.toHaveBeenCalled();
    expect(fixture.post).toHaveBeenLastCalledWith('/auth/firebase/linking/complete', {
      body: { attempt, idToken: 'linked-id' },
    });
  } finally {
    vi.unstubAllEnvs();
  }
});

it.each(['google.com', 'password', 'github.com'] as const)(
  'uses provider-scoped original proof for %s (AC-AUTH-13)',
  async (original) => {
    vi.stubEnv('NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL', '');
    const target = original === 'github.com' ? 'google.com' : 'github.com';
    const result = {
      providerId: original,
      accessToken: original === 'github.com' ? 'github-test-proof' : 'not.a.github.token',
      user: { email: 'owner@example.test', getIdToken: async () => 'original-id' },
    };
    fixture.post
      .mockResolvedValueOnce({
        data: { legacyPassword: false, firebaseIdentity: true, methods: [original] },
      })
      .mockResolvedValueOnce({ data: { attempt: 'a'.repeat(43) } });
    fixture.signInWithPopup.mockResolvedValue(result);
    fixture.signInWithEmailAndPassword.mockResolvedValue(result);

    await act(async () => root.render(<FirebaseLinking requestedMethod={target} />));
    await submitProof();
    expect(fixture.post).toHaveBeenLastCalledWith('/auth/firebase/linking/start', {
      body: {
        method: target,
        original: {
          kind: 'FIREBASE',
          idToken: 'original-id',
          ...(original === 'github.com' ? { githubAccessToken: 'github-test-proof' } : {}),
        },
      },
    });
  },
);

it('completes Google to password without attaching a GitHub token (AC-AUTH-13)', async () => {
  vi.stubEnv('NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL', '');
  vi.spyOn(window, 'close').mockImplementation(() => undefined);
  const attempt = 'a'.repeat(43);
  const email = 'owner@example.test';
  fixture.post
    .mockResolvedValueOnce({
      data: { legacyPassword: false, firebaseIdentity: true, methods: ['google.com'] },
    })
    .mockResolvedValueOnce({ data: { attempt } })
    .mockResolvedValueOnce({});
  fixture.signInWithPopup.mockResolvedValue({
    providerId: 'google.com',
    user: { email, getIdToken: async () => 'original-id' },
  });
  fixture.signInWithEmailAndPassword.mockResolvedValue({
    providerId: null,
    accessToken: 'not.a.github.token',
    user: { email, getIdToken: async () => 'password-id' },
  });

  await act(async () => root.render(<FirebaseLinking requestedMethod="password" />));
  await submitProof();
  const input = element.querySelector('input[autocomplete="new-password"]');
  expect(input).not.toBeNull();
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, 'Fixture123!');
    input?.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await submitProof();
  expect(fixture.post).toHaveBeenLastCalledWith('/auth/firebase/linking/complete', {
    body: { attempt, idToken: 'password-id' },
  });
});

async function submitProof() {
  const form = element.querySelector('form');
  expect(form).not.toBeNull();
  await act(async () => {
    form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
}
