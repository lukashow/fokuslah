'use client';

import { usePathname } from '@/i18n/navigation';
import { GuidedTour } from './guided-tour';
import { TAB_TOURS } from './tours';

/** Mounted once in the app shell; Settings and onboarding have no tour entry. */
export function TabTour() {
  const pathname = usePathname();
  const tour = TAB_TOURS[pathname];
  if (!tour) return null;
  return <GuidedTour tourId={tour.id} steps={tour.steps} />;
}
