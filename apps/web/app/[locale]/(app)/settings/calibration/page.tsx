import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { CalibrationProfilesSettings } from '@/features/attention-monitoring/calibration/calibration-profiles-settings';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('calibration.profiles');
  return { title: t('title') };
}

export default function CalibrationSettingsPage() {
  return <CalibrationProfilesSettings />;
}
