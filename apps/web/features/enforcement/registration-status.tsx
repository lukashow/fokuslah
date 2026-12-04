'use client';
import { useFormatter, useTranslations } from 'next-intl';
import { Icon } from '@fokuslah/ui';
import { Surface, Badge, PillButton, SkeletonRows } from '@/components/design';
import { Failure } from '@/components/catalog/presentation';
import { cn } from '@fokuslah/ui/lib/utils';
import { useBrowserInstallations } from './blocking-api';

export function RegistrationStatus() {
  const t = useTranslations('blocking'),
    fmt = useFormatter(),
    devices = useBrowserInstallations();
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
            <li key={d.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
              <span
                aria-hidden="true"
                title={t(d.online ? 'online' : 'offline')}
                className={cn(
                  'size-2 shrink-0 rounded-full',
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
              </span>
              <span className="text-xs tabular-nums text-muted-foreground">
                {t('lastSeen', {
                  time: fmt.dateTime(new Date(d.lastSeenAt), { timeStyle: 'short', dateStyle: 'short' }),
                })}
              </span>
              <Badge variant={d.online ? 'sage' : 'neutral'}>{t(d.online ? 'online' : 'offline')}</Badge>
            </li>
          ))}
        </ul>
      ) : (
        <p>{t('noInstallations')}</p>
      )}
      {devices.isSuccess && (
        <PillButton
          size="sm"
          variant="outline"
          className="justify-self-start"
          disabled={devices.isFetching}
          onClick={() => void devices.refetch()}
        >
          <Icon name="refresh" className="size-3.5" aria-hidden="true" />
          {t('refresh')}
        </PillButton>
      )}
    </Surface>
  );
}
