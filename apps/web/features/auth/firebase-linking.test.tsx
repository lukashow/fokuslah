import { act, type ComponentProps } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { FirebaseLinking } from './firebase-linking';

const owner = '39c43f44-de54-47dd-9c4f-522e4106c205';
const fixture = vi.hoisted(() => ({
  post: vi.fn(),
  replace: vi.fn(),
  returnedUser: vi.fn(),
}));

vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));
vi.mock('@/components/design', () => ({ PillButton: 'button' }));
vi.mock('@/i18n/navigation', () => ({
  Link: (props: ComponentProps<'a'>) => <a {...props} />,
  useRouter: () => fixture,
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
    signOut: async () => undefined,
    GithubAuthProvider: { credentialFromResult: () => undefined },
  },
}));

const existingMethods = { legacyPassword: true, firebaseIdentity: false, methods: [] };
let element: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('BroadcastChannel', undefined);
  vi.resetAllMocks();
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
  const attempt = 'a'.repeat(43);
  sessionStorage.setItem(
    'fk_link_redirect',
    JSON.stringify({ owner, target: 'github.com', attempt, startedAt: Date.now() }),
  );
  fixture.post.mockResolvedValueOnce({ data: existingMethods }).mockResolvedValueOnce({});
  fixture.returnedUser.mockResolvedValue({
    providerId: 'github.com',
    user: { email: 'owner@example.test', getIdToken: async () => 'local-id-token' },
  });

  await act(async () => root.render(<FirebaseLinking requestedMethod="github.com" />));
  await act(async () => vi.dynamicImportSettled());
  expect(fixture.post).toHaveBeenCalledWith('/auth/firebase/linking/complete', {
    body: { attempt, idToken: 'local-id-token' },
  });
  expect(close).toHaveBeenCalledOnce();
  expect(element.querySelector('[role="status"]')?.textContent).toBe('connectedReturning');
  await vi.waitFor(() =>
    expect(fixture.replace).toHaveBeenCalledWith('/settings/account#sign-in-methods'),
  );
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
