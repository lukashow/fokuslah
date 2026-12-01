import type { ReactNode } from 'react';
import { FocusScreenProvider } from '@/features/screen-monitoring/focus-screen-provider';
export default function FocusLayout({ children }: { children: ReactNode }) {
  return <FocusScreenProvider>{children}</FocusScreenProvider>;
}
