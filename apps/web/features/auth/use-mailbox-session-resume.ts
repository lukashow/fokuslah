'use client';

import { useEffect } from 'react';
import { api } from '@/lib/api-client';
import { useRouter } from '@/i18n/navigation';
import { getAuthStore } from '@/stores/auth';
import { authDestination, authHint } from './complete-email-verification';

const channelName = 'fk-mailbox-session';
type SessionMessage = { type: 'ready' | 'restored'; id: string };

/** This message carries no session data. The receiving tab must prove its cookie. */
export async function notifyMailboxSessionReady(): Promise<boolean> {
  if (typeof BroadcastChannel !== 'function') return false;
  try {
    const id = window.crypto.randomUUID();
    const channel = new BroadcastChannel(channelName);
    return await new Promise<boolean>((resolve) => {
      const finish = (restored: boolean) => {
        window.clearTimeout(timeout);
        channel.close();
        resolve(restored);
      };
      const timeout = window.setTimeout(() => finish(false), 2500);
      channel.onmessage = ({ data }: MessageEvent<SessionMessage>) => {
        if (data?.type === 'restored' && data.id === id) finish(true);
      };
      try {
        channel.postMessage({ type: 'ready', id } satisfies SessionMessage);
      } catch {
        finish(false);
      }
    });
  } catch {
    // The waiting tab also checks its cookie when it regains focus.
    return false;
  }
}

export function useMailboxSessionResume(waiting: boolean) {
  const router = useRouter();
  useEffect(() => {
    if (
      !waiting ||
      (process.env.NEXT_PUBLIC_FEATURE_FIREBASE_MAILBOX_RESUME !== 'true' &&
        process.env.NEXT_PUBLIC_FEATURE_FIREBASE_EMAIL_SIGN_IN !== 'true')
    )
      return;
    const store = getAuthStore();
    let active = true;
    let inFlight = false;
    let pendingId: string | undefined;
    let channel: BroadcastChannel | undefined;
    const restore = async () => {
      if (!active || inFlight || store.getState().session || !authHint()) return;
      inFlight = true;
      try {
        const { data } = await api.POST('/auth/refresh', {});
        if (!active || !data || store.getState().session) return;
        store.getState().setSession({
          accessToken: data.accessToken,
          accessTokenExpiresAt: data.accessTokenExpiresAt,
          userId: data.user.id,
        });
        if (pendingId) {
          try {
            channel?.postMessage({ type: 'restored', id: pendingId } satisfies SessionMessage);
          } catch {
            // An unavailable acknowledgement does not block navigation.
          }
        }
        router.replace(authDestination(data.user));
      } catch {
        // No valid session yet; stay on the waiting screen.
      } finally {
        inFlight = false;
      }
    };
    const onFocus = () => void restore();
    try {
      if (typeof BroadcastChannel === 'function') channel = new BroadcastChannel(channelName);
    } catch {
      // Focus still handles browsers where the channel is unavailable.
    }
    if (channel)
      channel.onmessage = ({ data }: MessageEvent<SessionMessage>) => {
        if (data?.type === 'ready' && typeof data.id === 'string' && data.id.length === 36) {
          pendingId = data.id;
          void restore();
        }
      };
    window.addEventListener('focus', onFocus);
    void restore();
    return () => {
      active = false;
      channel?.close();
      window.removeEventListener('focus', onFocus);
    };
  }, [router, waiting]);
}
