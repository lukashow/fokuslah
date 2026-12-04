'use client';
import { useFormatter, useTranslations } from 'next-intl';
import { Surface, Badge, PillButton, SkeletonRows } from '@/components/design';
import { Failure } from '@/components/catalog/presentation';
import { cn } from '@fokuslah/ui/lib/utils';
import {
  useBrowserInstallations,
  useLogoutAllInstallations,
  useLogoutInstallation,
} from './blocking-api';

export function RegistrationStatus() {
  const t = useTranslations('blocking'),
    fmt = useFormatter(),
    devices = useBrowserInstallations(),
    logout = useLogoutInstallation(),
    logoutAll = useLogoutAllInstallations();
  return (
    <Surface className="grid content-start gap-3">
      <h2 className="text-lg font-medium tracking-tight">{t('installations')}</h2>
      <p className="text-sm text-muted-foreground">{t('statusHelp')}</p>
      {devices.isPending ? (
        <SkeletonRows count={2} />
      ) : devices.isError ? (
        <Failure error={devices.error} retry={() => void devices.refetch()} />
      ) : devices.data.length ? (
        <ul className="flex flex-col divide-y divide-black/5 rounded-lg border border-black/10 dark:divide-white/10 dark:border-white/10">
          {devices.data.map((d) => (
            <li key={d.id} className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center">
              <span
                aria-hidden="true"
                title={t(d.online ? 'online' : 'offline')}
                className={cn(
                  'size-2 shrink-0 rounded-full sm:mt-2',
                  d.online ? 'bg-sage' : 'bg-black/20 dark:bg-white/25',
                )}
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-ink dark:text-white">
                  {d.name}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {t(d.platform === 'CHROME' ? 'chrome' : 'firefox')} · {t('version', { version: d.appVersion })}
                </span>
                <span className="block text-xs tabular-nums text-muted-foreground">
                  {t('lastSeen', {
                    time: fmt.dateTime(new Date(d.lastSeenAt), { timeStyle: 'short', dateStyle: 'short' }),
                  })}
                </span>
              </span>
              <span className="flex items-center gap-2">
                <Badge variant={d.online ? 'sage' : 'neutral'}>{t(d.online ? 'online' : 'offline')}</Badge>
                <PillButton
                  size="sm"
                  variant="outline"
                  disabled={logout.isPending}
                  onClick={() => logout.mutate(d.id)}
                  aria-label={t('logoutDevice', { name: d.name })}
                >
                  {t('logout')}
                </PillButton>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p>{t('noInstallations')}</p>
      )}
      {devices.isSuccess && devices.data.length > 0 && (
        <PillButton
          size="sm"
          variant="outline"
          className="justify-self-start"
          disabled={logoutAll.isPending || devices.isFetching}
          onClick={() => logoutAll.mutate()}
        >
          {t('logoutAll')}
        </PillButton>
      )}
    </Surface>
  );
}
