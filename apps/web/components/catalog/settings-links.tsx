'use client';
import { useTranslations } from 'next-intl';
import { APP_ROUTES } from '@fokuslah/shared';
import { useMeQuery } from '@/features/users';
import { Link, usePathname } from '@/i18n/navigation';
import { pillButtonClasses } from '@/components/design/pill-button';
import { useAuthStore } from '@/providers/auth-provider';
import { isBrowserEnforcementEnabled } from '@/lib/env';

export function CatalogSettingsLinks() {
  const current = usePathname();
  const t = useTranslations('catalog');
  const settings = useTranslations('screen.settings');
  const blocking = useTranslations('blocking');
  const me = useMeQuery();
  const owner = useAuthStore((s) => s.session?.userId);
  return (
    <nav aria-label={t('links')} className="mb-4 flex flex-wrap gap-2">
      {[
        [APP_ROUTES.SETTINGS_DISTRACTIONS, t('targets.title')],
        [APP_ROUTES.SETTINGS_MONITORING, settings('title')],
        [APP_ROUTES.SETTINGS_AMBIENCE, t('ambience')],
        [APP_ROUTES.SETTINGS_PRIVACY, t('privacy')],
        ...(isBrowserEnforcementEnabled()
          ? [[APP_ROUTES.SETTINGS_BLOCKING, blocking('title')]]
          : []),
        ...(me.data?.id === owner && me.data?.role === 'ADMIN'
          ? [
              [APP_ROUTES.ADMIN_PRESETS, t('presets.title')],
              [APP_ROUTES.ADMIN_MEDIA, t('media.title')],
            ]
          : []),
      ].map(
        ([href, label]) =>
          href && (
            <Link
              key={href}
              href={href}
              prefetch
              aria-current={current === href ? 'page' : undefined}
              className={pillButtonClasses({
                variant: current === href ? 'primary' : 'outline',
                size: 'sm',
              })}
            >
              {label}
            </Link>
          ),
      )}
    </nav>
  );
}
