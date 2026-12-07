import { getLocale } from 'next-intl/server';
import { APP_ROUTES } from '@fokuslah/shared';
import { redirect } from '@/i18n/navigation';

export default async function RetiredPasswordPage() {
  return redirect({ href: APP_ROUTES.LOGIN, locale: await getLocale() });
}
