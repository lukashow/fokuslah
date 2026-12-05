import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { DeviceIntegrationSettings } from '@/features/notifications';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('pwa');
  return { title: t('deviceIntegration') };
}

export default function DeviceIntegrationPage() {
  return <DeviceIntegrationSettings />;
}
