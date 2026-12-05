import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { FirebaseAuthRoute } from './firebase-auth-route';
import { rememberPendingVerification, VERIFICATION_TTL } from './pending-email-verification';

const fixture = vi.hoisted(() => ({
  query: '',
  loadClient: vi.fn(),
  initSDK: vi.fn(() => ({ currentUser: { uid: 'pending' } })),
  signOut: vi.fn(),
  router: { replace: vi.fn() },
}));

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(fixture.query),
}));
vi.mock('next-intl', () => ({
  useLocale: () => 'en',
  useTranslations: () => (key: string) => key,
}));
vi.mock('@/i18n/navigation', () => ({ Link: 'a', useRouter: () => fixture.router }));
vi.mock('@/providers/auth-provider', () => ({
  useAuthStore: (select: (state: { session: null; setSession: () => void }) => unknown) =>
    select({ session: null, setSession: () => undefined }),
}));
vi.mock('./login-form', () => ({ LoginForm: () => <p>Legacy sign-in</p> }));
vi.mock('./firebase-client', () => {
  fixture.loadClient();
  return { openFirebase: fixture.initSDK, sdk: { signOut: fixture.signOut } };
});

afterEach(() => {
  sessionStorage.clear();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it.each([
  { query: '', label: 'Legacy sign-in', expired: false },
  { query: 'reauth=delete', label: 'sessionRequired', expired: false },
  { query: 'reauth=delete', label: 'sessionRequired', expired: true },
])(
  'regression: Firebase off clears pending state without loading the SDK ($label, expired=$expired)',
  async ({ query, label, expired }) => {
    fixture.query = query;
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.stubEnv('NEXT_PUBLIC_FEATURE_FIREBASE_AUTH', 'false');
    vi.stubEnv('NEXT_PUBLIC_FIREBASE_PROJECT_ID', 'previous-project');
    vi.stubEnv('NEXT_PUBLIC_FIREBASE_API_KEY', 'fixture-api-key');
    vi.stubEnv('NEXT_PUBLIC_FIREBASE_APP_ID', 'fixture-app-id');
    const now = Date.now();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
    expect(
      rememberPendingVerification('pending', undefined, expired ? now - VERIFICATION_TTL + 1 : now),
    ).toBeDefined();
    clock.mockReturnValue(now + 2);
    expect(sessionStorage.length).toBe(1);

    const container = document.createElement('div');
    const root = createRoot(container);
    try {
      await act(async () => root.render(<FirebaseAuthRoute route="login" />));
      await act(async () => vi.dynamicImportSettled());
      expect(container.textContent).toBe(label);
      expect(fixture.loadClient).not.toHaveBeenCalled();
      expect(fixture.initSDK).not.toHaveBeenCalled();
      expect(fixture.signOut).not.toHaveBeenCalled();
      expect(sessionStorage.length).toBe(0);
    } finally {
      await act(async () => root.unmount());
      clock.mockRestore();
    }
  },
);
