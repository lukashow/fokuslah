import { act, type ComponentProps } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { LoginForm } from './login-form';

const fixture = vi.hoisted(() => ({
  login: {
    error: undefined as unknown,
    isPending: false,
    mutateAsync: vi.fn(),
  },
}));

vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams() }));
vi.mock('next-intl', () => ({
  useTranslations:
    (namespace?: string) =>
    (key: string): string =>
      namespace ? `${namespace}.${key}` : key,
}));
vi.mock('@/i18n/navigation', () => ({
  Link: ({ children, ...props }: ComponentProps<'a'>) => <a {...props}>{children}</a>,
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock('@/components/design', () => ({ PillButton: 'button' }));
vi.mock('./hooks', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./hooks')>();
  return { ...actual, useLoginMutation: () => fixture.login };
});

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

async function renderWithError(error: unknown) {
  fixture.login.error = error;
  await act(async () => root.render(<LoginForm />));
  return container.querySelector('[role=alert]')?.textContent;
}

it('regression: a 500 without the API error envelope does not blame the credentials', async () => {
  expect(await renderWithError('<html><body>Internal Server Error</body></html>')).toBe(
    'errors.GENERIC',
  );
});

it('renders the API server-error code when the 500 carries an envelope', async () => {
  expect(
    await renderWithError({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected error occurred.',
        requestId: 'fixture-request',
      },
    }),
  ).toBe('errors.INTERNAL_ERROR');
});

it('shows a token-specific message when the API explicitly rejects the credentials', async () => {
  expect(
    await renderWithError({
      error: {
        code: 'AUTH_INVALID_CREDENTIALS',
        message: 'Invalid credentials',
        requestId: 'fixture-request',
      },
    }),
  ).toBe('auth.firebase.credentialErrors.invalidSignInToken');
});
