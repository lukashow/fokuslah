import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { CalibrationWizard } from '@/features/attention-monitoring/calibration/calibration-wizard';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('calibration.wizard');
  return { title: t('title') };
}

export default function CalibratePage() {
  return (
    <div className="mx-auto max-w-3xl px-5 py-8 sm:px-8">
      <CalibrationWizard />
    </div>
  );
}
