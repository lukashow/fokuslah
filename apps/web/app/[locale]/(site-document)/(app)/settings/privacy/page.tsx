import { APP_ROUTES } from '@fokuslah/shared';
import { getLocale } from 'next-intl/server';
import { redirect } from '@/i18n/navigation';

export default async function PrivacySettingsPage() {
  return redirect({ href: APP_ROUTES.SETTINGS_ACCOUNT + '#privacy-and-data', locale: await getLocale() });
}