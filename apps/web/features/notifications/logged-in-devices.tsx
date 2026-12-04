'use client';

import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { useFormatter, useTranslations } from 'next-intl';
import { z } from 'zod';
import { AUTH_CLIENT_TYPES } from '@fokuslah/shared';
import { Icon } from '@fokuslah/ui';
import { Badge, PillButton, Surface, SkeletonRows } from '@/components/design';
import { api } from '@/lib/api-client';
import { useAuthStore } from '@/providers/auth-provider';
import { cn } from '@fokuslah/ui/lib/utils';

/** Wire format of `GET /auth/sessions` (ISO lastUsedAt). */
const AuthSessionsWireSchema = z.array(
  z.strictObject({
    id: z.uuid(),
    clientType: z.enum(AUTH_CLIENT_TYPES),
    deviceLabel: z.string().nullable(),
    userAgent: z.string().nullable(),
    lastUsedAt: z.iso.datetime(),
    current: z.boolean(),
  }),
);

type SessionRow = z.infer<typeof AuthSessionsWireSchema>[number];

/** Icon for a session's client type, refined by the user agent. */
function iconFor(session: SessionRow): Parameters<typeof Icon>[0]['name'] {
  const ua = session.userAgent ?? '';
  if (session.clientType === 'EXTENSION') return 'puzzle';
  if (session.clientType === 'ANDROID' || session.clientType === 'CAMERA_COMPANION')
    return 'device-mobile';
  if (session.clientType === 'WEB') {
    // A phone browser still deserves a phone icon.
    if (/android|iphone|ipad|mobile/i.test(ua)) return 'device-mobile';
    return 'device-desktop';
  }
  return 'device-desktop';
}

/** Short "Browser · OS" summary parsed from the user agent. */
function summaryFor(session: SessionRow, t: (k: string) => string): string {
  const ua = session.userAgent ?? '';
  const browser = /edg\//i.test(ua)
    ? 'Edge'
    : /opr\/|opera/i.test(ua)
      ? 'Opera'
      : /firefox\//i.test(ua)
        ? 'Firefox'
        : /chrome\//i.test(ua)
          ? 'Chrome'
          : /safari\//i.test(ua)
            ? 'Safari'
            : t('unknownBrowser');
  const os = /windows/i.test(ua)
    ? 'Windows'
    : /mac os x|macintosh/i.test(ua)
      ? 'macOS'
      : /android/i.test(ua)
        ? 'Android'
        : /iphone|ipad|ios/i.test(ua)
          ? 'iOS'
          : /linux/i.test(ua)
            ? 'Linux'
            : t('unknownOs');
  return `${browser} · ${os}`;
}

/** Name line: device label when known, otherwise the parsed summary. */
function nameFor(session: SessionRow, t: (k: string) => string): string {
  return session.deviceLabel ?? summaryFor(session, t);
}

/**
 * Logged-in devices list: every active auth session (web browsers,
 * extensions, Android phones) with a type icon, browser/OS summary,
 * last-used time, and per-device logout. The current device is marked
 * "This device" and cannot be logged out from here.
 */
export function LoggedInDevices() {
  const t = useTranslations('devices');
  const fmt = useFormatter();
  const cache = useQueryClient();
  const userId = useAuthStore((s) => s.session?.userId);

  const sessions = useQuery({
    queryKey: ['auth-sessions', userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await api.GET('/auth/sessions');
      if (error) throw error;
      return AuthSessionsWireSchema.parse(data);
    },
  });

  const logout = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await api.DELETE('/auth/sessions/{id}', { params: { path: { id } } });
      if (error) throw error;
    },
    onSuccess: () => {
      void cache.invalidateQueries({ queryKey: ['auth-sessions', userId] });
    },
  });

  return (
    <Surface className="grid content-start gap-3">
      <h2 className="text-lg font-medium tracking-tight text-ink dark:text-white">
        {t('loggedInTitle')}
      </h2>
      <p className="text-sm text-muted-foreground">{t('loggedInBody')}</p>
      {sessions.isPending ? (
        <SkeletonRows count={3} />
      ) : sessions.isError ? (
        <div className="flex items-center gap-3">
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {t('loggedInError')}
          </p>
          <PillButton size="sm" variant="outline" onClick={() => void sessions.refetch()}>
            {t('loggedInRetry')}
          </PillButton>
        </div>
      ) : sessions.data.length ? (
        <ul className="flex flex-col divide-y divide-black/5 rounded-lg border border-black/10 dark:divide-white/10 dark:border-white/10">
          {sessions.data.map((session) => (
            <li
              key={session.id}
              className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center"
            >
              <Icon
                name={iconFor(session)}
                className="size-5 shrink-0 text-muted-foreground sm:mt-2"
                aria-hidden="true"
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-ink dark:text-white">
                  {nameFor(session, t)}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {summaryFor(session, t)}
                </span>
                <span className="block text-xs tabular-nums text-muted-foreground">
                  {t('lastUsed', {
                    time: fmt.dateTime(new Date(session.lastUsedAt), {
                      timeStyle: 'short',
                      dateStyle: 'short',
                    }),
                  })}
                </span>
              </span>
              <span className="flex items-center gap-2">
                {session.current ? (
                  <Badge variant="sage">{t('thisDevice')}</Badge>
                ) : null}
                <PillButton
                  size="sm"
                  variant="outline"
                  disabled={session.current || logout.isPending}
                  aria-label={t('logoutDevice', { name: nameFor(session, t) })}
                  onClick={() => logout.mutate(session.id)}
                >
                  {t('logout')}
                </PillButton>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">{t('loggedInEmpty')}</p>
      )}
      {logout.isError ? (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {t('loggedInLogoutError')}
        </p>
      ) : null}
      {sessions.isSuccess && sessions.data.some((s) => !s.current) ? (
        <PillButton
          size="sm"
          variant="outline"
          className="justify-self-start"
          disabled={logout.isPending}
          onClick={() => {
            for (const session of sessions.data ?? []) {
              if (!session.current) logout.mutate(session.id);
            }
          }}
        >
          <Icon name="logout" className="size-3.5" aria-hidden="true" />
          {t('logoutOthers')}
        </PillButton>
      ) : null}
    </Surface>
  );
}
