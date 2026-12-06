import { redirect } from 'next/navigation';
import { APP_ROUTES } from '@fokuslah/shared';

export default async function HistoryPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  redirect(`/${locale}${APP_ROUTES.ANALYTICS}#history`);
}
