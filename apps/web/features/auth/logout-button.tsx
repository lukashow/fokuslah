'use client';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { APP_ROUTES } from '@fokuslah/shared';
import { useLogoutMutation } from './hooks';

/** Signs the user out; the M1-01 placeholder page pairs it with the continue link. */
export function LogoutButton() {
  const t = useTranslations('auth');
  const router = useRouter();
  const logout = useLogoutMutation();

  return (
    <button
      type="button"
      disabled={logout.isPending}
      className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 disabled:opacity-50"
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
