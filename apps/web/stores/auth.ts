import type { AuthResult } from '@fokuslah/schemas';
import { createStore } from 'zustand/vanilla';

type WebSession = Pick<AuthResult, 'accessToken' | 'accessTokenExpiresAt'> & {
  userId: AuthResult['user']['id'];
};

interface AuthState {
  session: WebSession | null;
  /** True once the boot-time restore from the refresh cookie has settled (or was not needed). */
  restored: boolean;
  setSession: (session: WebSession) => void;
  clearSession: () => void;
  markRestored: () => void;
}

/** No persistence middleware. In particular, neither the refresh cookie nor a user object belongs here. */
export function createAuthStore() {
  return createStore<AuthState>()((set) => ({
    session: null,
    restored: false,
    setSession: ({ accessToken, accessTokenExpiresAt, userId }) =>
      set({ session: { accessToken, accessTokenExpiresAt, userId } }),
    clearSession: () => set({ session: null }),
    markRestored: () => set({ restored: true }),
  }));
}

export type AuthStore = ReturnType<typeof createAuthStore>;
let browserStore: AuthStore | undefined;

export function getAuthStore(): AuthStore {
  // Client Components can render on the server. Never share credentials across SSR requests.
  return typeof window === 'undefined' ? createAuthStore() : (browserStore ??= createAuthStore());
}
