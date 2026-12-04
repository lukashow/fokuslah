'use client';
import { useTranslations } from 'next-intl';
import { Surface, Badge, PillButton } from '@/components/design';
import { Failure, Loading, rowClass } from '@/components/catalog/presentation';
import { useBrowserInstallations } from './blocking-api';

export function RegistrationStatus() {
  const t = useTranslations('blocking'),
    devices = useBrowserInstallations();
  return (
    <Surface className="grid content-start gap-3">
      <h2 className="text-lg font-medium tracking-tight">{t('installations')}</h2>
      <p className="text-sm text-muted-foreground">{t('statusHelp')}</p>
      {devices.isPending ? (
        <Loading />
      ) : devices.isError ? (
        <Failure error={devices.error} retry={() => void devices.refetch()} />
      ) : devices.data.length ? (
        <ul>
          {devices.data.map((d) => (
            <li key={d.id} className={rowClass}>
              <span className="break-words">
                {d.name} · {t(d.platform === 'CHROME' ? 'chrome' : 'firefox')}
              </span>
              <Badge variant="sage">{t('registered')}</Badge>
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
          {t('refresh')}
        </PillButton>
      )}
    </Surface>
  );
}
