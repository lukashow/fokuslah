import { APP_ROUTES, TERMS_VERSION } from '@fokuslah/shared';
import { RegisterSchema } from '@fokuslah/schemas';
import { z } from 'zod';
import { VERIFICATION_CONTINUE_QUERY } from '@/lib/firebase-auth-boundary';

export const VERIFICATION_TTL = 5 * 60_000;
export const VERIFICATION_INTERVAL = 15_000;
const KEY = 'fokuslah-pending-email';
const schema = z.object({
  uid: z.string().min(1),
  project: z.string().min(1),
  expiresAt: z.number().int(),
  suspended: z.literal(true).optional(),
  signup: z
    .object({
      // Read names from already-issued links; new signup attempts only save Terms.
      displayName: RegisterSchema.shape.displayName.optional(),
      termsVersion: z.literal(TERMS_VERSION),
    })
    .optional(),
});
export type PendingVerification = z.infer<typeof schema>;

export function clearPendingVerification() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* storage is optional */
  }
}

export function readExpiredPendingUid(): string | undefined {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
    if (
      typeof value !== 'object' ||
      value === null ||
      !('uid' in value) ||
      typeof value.uid !== 'string' ||
      !('project' in value) ||
      value.project !== process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID
    )
      return;
    if (!readPendingVerification()) return value.uid;
  } catch {
    /* do not sign out an unrelated or malformed identity */
  }
}

export function readPendingVerification(): PendingVerification | undefined {
  try {
    const state = schema.safeParse(JSON.parse(sessionStorage.getItem(KEY) ?? 'null'));
    const now = Date.now();
    if (
      state.success &&
      state.data.project === process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID &&
      state.data.expiresAt > now &&
      state.data.expiresAt <= now + VERIFICATION_TTL &&
      (!state.data.suspended || isIntendedResume())
    ) {
      if (state.data.suspended) {
        sessionStorage.setItem(KEY, JSON.stringify({ ...state.data, suspended: undefined }));
      }
      return state.data;
    }
  } catch {
    /* invalid or disabled storage fails closed */
  }
  clearPendingVerification();
}

function isIntendedResume() {
  if (/^\/(?:en|ms|zh-CN)\/auth\/action\/?$/.test(location.pathname)) return true;
  const navigation = performance.getEntriesByType('navigation')[0] as
    PerformanceNavigationTiming | undefined;
  return navigation?.type === 'reload';
}

export function suspendPendingVerification() {
  const pending = readPendingVerification();
  if (!pending) return;
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ ...pending, suspended: true }));
  } catch {
    clearPendingVerification();
  }
}

export function rememberPendingVerification(
  uid: string,
  signup?: PendingVerification['signup'],
  dispatchedAt = Date.now(),
) {
  clearPendingVerification();
  const state = schema.safeParse({
    uid,
    project: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    expiresAt: dispatchedAt + VERIFICATION_TTL,
    signup,
  });
  if (!state.success || state.data.expiresAt <= Date.now()) return;
  try {
    sessionStorage.setItem(KEY, JSON.stringify(state.data));
    return state.data;
  } catch {
    /* no persistent auto-completion without tab storage */
  }
}

export function emailActionSettings(locale: string, mode: 'verifyEmail' | 'resetPassword') {
  const url = new URL('/' + locale + APP_ROUTES.EMAIL_ACTION, window.location.origin);
  // A hosted handler can verify the address before forwarding to the continuation URL.
  if (mode === 'verifyEmail') url.search = VERIFICATION_CONTINUE_QUERY;
  return {
    url: url.href,
    handleCodeInApp: false,
  };
}

export function verificationChannel() {
  try {
    return new BroadcastChannel('fokuslah-email-verification');
  } catch {
    return undefined;
  }
}

export function notifyVerification(message: 'verified' | 'signed-in') {
  const channel = verificationChannel();
  try {
    channel?.postMessage(message);
  } catch {
    /* focus or polling remains available */
  } finally {
    channel?.close();
  }
}

export function sameVerifiedEmail(left: string | null, right: string | undefined) {
  return Boolean(left && right && left.toLowerCase() === right.toLowerCase());
}
