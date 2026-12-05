import type { AuthResult } from '@fokuslah/schemas';
import { APP_ROUTES } from '@fokuslah/shared';
import { api } from '@/lib/api-client';
import { getAuthStore } from '@/stores/auth';
import type { FirebaseUser } from './firebase-client';
import { authErrorCode } from './hooks';
import {
  clearPendingVerification,
  readPendingVerification,
  sameVerifiedEmail,
  notifyVerification,
} from './pending-email-verification';

let inFlight = false;

export type VerifiedSignup = { signupUser: FirebaseUser; expiresAt: number };

export function authHint() {
  return document.cookie.split(';').some((part) => part.trim() === 'fk_auth=1');
}

function firstPartySessionPresent() {
  const { session, restored } = getAuthStore().getState();
  return Boolean(session) || (authHint() && !restored);
}

export function authDestination(user: AuthResult['user']) {
  return user.status === 'PENDING_DELETION'
    ? APP_ROUTES.SETTINGS_PRIVACY
    : user.onboarding.completed
      ? APP_ROUTES.DASHBOARD
      : APP_ROUTES.ONBOARDING;
}

export async function completeEmailVerification(
  signal: AbortSignal,
  email?: string,
): Promise<AuthResult | VerifiedSignup | undefined> {
  const pending = readPendingVerification();
  if (!pending || inFlight || signal.aborted || firstPartySessionPresent() || !navigator.locks)
    return;
  inFlight = true;
  try {
    return await navigator.locks.request(
      'fokuslah-verified-email-exchange',
      { ifAvailable: true },
      async (lock) => {
        const active = readPendingVerification();
        if (
          !lock ||
          signal.aborted ||
          firstPartySessionPresent() ||
          active?.expiresAt !== pending.expiresAt ||
          active.uid !== pending.uid
        )
          return;
        const { sdk, openFirebase } = await import('./firebase-client');
        const auth = await openFirebase();
        await auth.authStateReady();
        const user = auth.currentUser;
        if (!user || user.uid !== pending.uid) {
          clearPendingVerification();
          return;
        }
        if (email && !sameVerifiedEmail(user.email, email)) return;
        await user.reload();
        if (user.emailVerified !== true || (email && !sameVerifiedEmail(user.email, email))) return;
        const idToken = await user.getIdToken(true);
        // The readable cookie is a hint only. A logout can leave a stale hint,
        // whereas a concurrent sign-in can create a live cookie in another tab.
        if (authHint()) {
          if (signal.aborted || firstPartySessionPresent()) return;
          const existing = await api.POST('/auth/refresh', { signal });
          if (existing.data || existing.response?.status !== 401) return;
        }
        const current = readPendingVerification();
        if (
          !current ||
          current.uid !== pending.uid ||
          current.expiresAt !== pending.expiresAt ||
          auth.currentUser?.uid !== pending.uid ||
          signal.aborted ||
          firstPartySessionPresent()
        )
          return;
        const { data, error } = await api.POST('/auth/firebase', {
          signal,
          body: { idToken, intent: 'LOGIN' },
        });
        if (!data && authErrorCode(error, 'GENERIC') === 'AUTH_FIREBASE_SIGNUP_REQUIRED') {
          if (
            !signal.aborted &&
            !firstPartySessionPresent() &&
            auth.currentUser === user &&
            readPendingVerification()?.expiresAt === pending.expiresAt
          )
            return { signupUser: user, expiresAt: pending.expiresAt };
          return;
        }
        if (!data) throw error;
        clearPendingVerification();
        // The cookie was issued already; an SDK cleanup error must not retry the exchange.
        try {
          await sdk.signOut(auth);
        } catch {
          /* the pending state cannot be re-used */
        }
        notifyVerification('signed-in');
        return data;
      },
    );
  } finally {
    inFlight = false;
  }
}

export async function discardPendingEmail(uid: string) {
  const { sdk, openFirebase } = await import('./firebase-client');
  const auth = await openFirebase();
  if (auth.currentUser?.uid === uid) await sdk.signOut(auth);
}
