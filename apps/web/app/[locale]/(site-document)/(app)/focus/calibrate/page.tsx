import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { CameraCalibrationView } from '@/features/attention-monitoring/components/camera-calibration-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('calibrate');
  return { title: t('title') };
}

export default function FocusCalibratePage() {
  return <CameraCalibrationView />;
}
