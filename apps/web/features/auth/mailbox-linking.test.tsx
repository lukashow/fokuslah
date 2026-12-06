import { act, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { MailboxLinkAction, beginMailboxSocial } from './mailbox-linking';
import { getAuthStore } from '@/stores/auth';
import { notifyMailboxSessionReady } from './use-mailbox-session-resume';

const api = vi.hoisted(() => ({ POST: vi.fn() }));
const emulator = vi.hoisted(() => ({ url: vi.fn() }));
const replace = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api-client', () => ({ api }));
vi.mock('@/lib/firebase-auth-boundary', () => ({
  AUTH_LINKING_REFRESH_CHANNEL: 'test-refresh',
  firebaseAuthEmulatorUrl: emulator.url,
}));
vi.mock('./firebase-password-field', () => ({
  FirebasePasswordField: ({ onChange }: { onChange: (value: string) => void }) => (
    <button type="button" onClick={() => onChange('TestOnly-234!')}>
      set fixture password
    </button>
  ),
}));
vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href }: { href: string }) => <a href={href} />,
  useRouter: () => ({ replace }),
}));

async function render(element: React.ReactNode) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  await act(async () => root.render(<StrictMode>{element}</StrictMode>));
  return {
    host,
    cleanup: async () => {
      await act(async () => root.unmount());
      host.remove();
    },
  };
}

afterEach(() => {
  document.cookie = 'fk_auth=; Max-Age=0; path=/';
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  getAuthStore().getState().clearSession();
  vi.resetAllMocks();
});

it('accepts only the original tab acknowledgement for this confirmation event', async () => {
  const close = vi.fn();
  vi.stubGlobal(
    'BroadcastChannel',
    class {
      onmessage?: (event: MessageEvent) => void;
      close = close;
      postMessage({ id }: { id: string }) {
        this.onmessage?.(new MessageEvent('message', { data: { type: 'restored', id: 'wrong' } }));
        expect(close).not.toHaveBeenCalled();
        this.onmessage?.(new MessageEvent('message', { data: { type: 'restored', id } }));
      }
    },
  );
  await expect(notifyMailboxSessionReady()).resolves.toBe(true);
  expect(close).toHaveBeenCalledOnce();
});

it('restores the waiting tab on focus after the confirmation tab creates a session', async () => {
  vi.stubEnv('NEXT_PUBLIC_FEATURE_FIREBASE_MAILBOX_RESUME', 'true');
  vi.stubGlobal('BroadcastChannel', undefined);
  api.POST.mockResolvedValueOnce({
    data: {
      accessToken: 'fixture',
      accessTokenExpiresAt: '2026-12-07T00:00:00Z',
      user: { id: 'original-app-user', status: 'ACTIVE', onboarding: { completed: true } },
    },
  });
  const view = await render(<MailboxLinkAction mode="mailboxRequested" />);
  try {
    expect(api.POST).not.toHaveBeenCalled();
    document.cookie = 'fk_auth=1; path=/';
    await act(async () => {
      window.dispatchEvent(new Event('focus'));
      window.dispatchEvent(new Event('focus'));
    });
    expect(api.POST).toHaveBeenCalledExactlyOnceWith('/auth/refresh', {});
    expect(getAuthStore().getState().session?.userId).toBe('original-app-user');
    expect(replace).toHaveBeenCalledWith('/dashboard');
  } finally {
    await view.cleanup();
  }
});

it.each(['github.com', 'google.com'] as const)(
  'resumes %s only after successful confirmation',
  async (method) => {
    vi.stubEnv('NEXT_PUBLIC_FEATURE_FIREBASE_MAILBOX_RESUME', 'true');
    const confirmation = 'c'.repeat(43);
    history.replaceState(
      {},
      '',
      `/en/auth/action?mode=mailboxLink#method=${method}&confirmation=${confirmation}`,
    );
    api.POST.mockResolvedValueOnce({}).mockResolvedValueOnce({
      data: {
        accessToken: 'fixture',
        accessTokenExpiresAt: '2026-12-07T00:00:00Z',
        user: { id: 'original-app-user', status: 'ACTIVE', onboarding: { completed: true } },
      },
    });
    vi.stubGlobal('BroadcastChannel', undefined);
    const view = await render(<MailboxLinkAction mode="mailboxLink" />);
    try {
      expect(api.POST).not.toHaveBeenCalled();
      await act(async () => view.host.querySelector('button')?.click());
      expect(api.POST).toHaveBeenNthCalledWith(1, '/auth/firebase/mailbox/complete-social', {
        body: { method, confirmation },
      });
      expect(api.POST).toHaveBeenNthCalledWith(2, '/auth/firebase/mailbox/resume', {
        body: { confirmation },
      });
      expect(getAuthStore().getState().session?.userId).toBe('original-app-user');
      expect(replace).toHaveBeenCalledWith('/dashboard');
    } finally {
      await view.cleanup();
    }
  },
);

it('removes the confirmation from the URL without consuming it on load', async () => {
  const confirmation = 'a'.repeat(43);
  history.replaceState(
    {},
    '',
    `/en/auth/action?mode=mailboxLink#method=github.com&confirmation=${confirmation}`,
  );
  api.POST.mockResolvedValue({});
  const refresh = vi.fn();
  vi.stubGlobal(
    'BroadcastChannel',
    class {
      postMessage = refresh;
      close() {}
    },
  );
  const view = await render(<MailboxLinkAction mode="mailboxLink" />);
  try {
    expect(location.hash).toBe('');
    expect(location.search).toBe('');
    expect(api.POST).not.toHaveBeenCalled();
    await act(async () => view.host.querySelector('button')?.click());
    expect(api.POST).toHaveBeenCalledExactlyOnceWith('/auth/firebase/mailbox/complete-social', {
      body: { method: 'github.com', confirmation },
    });
    expect(refresh).toHaveBeenCalledWith('refresh');
    expect(view.host.textContent).toContain('connected');
  } finally {
    await view.cleanup();
  }
});

it('never follows an unexpected authorization origin', async () => {
  api.POST.mockResolvedValue({
    data: { authorizeUrl: 'https://example.test/login/oauth/authorize' },
  });
  await expect(beginMailboxSocial('github.com')).rejects.toThrow('Unexpected provider destination');
  expect(api.POST).toHaveBeenCalledExactlyOnceWith('/auth/firebase/mailbox/start', {
    body: { method: 'github.com' },
  });
});

it('only sends a password from the explicitly submitted mailbox action', async () => {
  emulator.url.mockReturnValue('http://127.0.0.1:9099');
  const confirmation = 'b'.repeat(43);
  history.replaceState(
    {},
    '',
    `/en/auth/action?mode=mailboxLink#method=password&confirmation=${confirmation}`,
  );
  api.POST.mockResolvedValue({});
  vi.stubGlobal('BroadcastChannel', undefined);
  const view = await render(<MailboxLinkAction mode="mailboxLink" />);
  try {
    expect(api.POST).not.toHaveBeenCalled();
    await act(async () =>
      view.host
        .querySelector('form button[type=button]')
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true })),
    );
    expect(api.POST).not.toHaveBeenCalled();
    await act(async () =>
      view.host
        .querySelector('form')
        ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })),
    );
    expect(api.POST).toHaveBeenCalledExactlyOnceWith('/auth/firebase/mailbox/complete-password', {
      body: { method: 'password', confirmation, password: 'TestOnly-234!' },
    });
    expect(view.host.textContent).toContain('connected');
  } finally {
    await view.cleanup();
  }
});
