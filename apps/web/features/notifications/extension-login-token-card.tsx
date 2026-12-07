'use client';

import { useTranslations } from 'next-intl';
import { APP_ROUTES } from '@fokuslah/shared';
import { Surface, pillButtonClasses } from '@/components/design';
import { Link } from '@/i18n/navigation';

export function ExtensionLoginTokenCard() {
  const t = useTranslations('settings.account.accessToken');
  return (
    <Surface className="flex flex-col gap-2" data-testid="extension-login-token-card">
      <h2 className="text-lg font-medium">{t('title')}</h2>
      <p className="text-sm text-muted-foreground">{t('description')}</p>
      <Link
        className={pillButtonClasses({
          variant: 'outline',
          size: 'sm',
          className: 'w-fit rounded-lg',
        })}
        href={APP_ROUTES.SETTINGS_ACCOUNT}
      >
        {t('manage')}
      </Link>
    </Surface>
  );
}
