import { notFound } from 'next/navigation';
import { BlockingSettings } from '@/features/enforcement/blocking-settings';
import { isBrowserEnforcementEnabled } from '@/lib/env';

export default function Page() {
  if (!isBrowserEnforcementEnabled()) notFound();
  return <BlockingSettings />;
}
