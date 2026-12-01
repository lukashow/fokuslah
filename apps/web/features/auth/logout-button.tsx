'use client';
import { useRouter } from '@/i18n/navigation';
import { useTranslations } from 'next-intl';
import { APP_ROUTES } from '@fokuslah/shared';
import { useLogoutMutation } from './hooks';

/** Signs the user out and returns to the localized login page. */
export function LogoutButton() {
  const t = useTranslations('auth');
  const router = useRouter();
  const logout = useLogoutMutation();

  return (
    <button
      type="button"
      disabled={logout.isPending}
      className="rounded-md border border-black/15 dark:border-white/15 px-4 py-2 text-sm font-medium text-ink/80 dark:text-white/80 disabled:opacity-50"
      onClick={() => {
        logout.mutate(undefined, {
          onSuccess: () => router.push(APP_ROUTES.LOGIN),
          onError: () => router.push(APP_ROUTES.LOGIN),
        });
      }}
    >
      {logout.isPending ? t('logout.submitting') : t('logout.submit')}
    </button>
  );
}
