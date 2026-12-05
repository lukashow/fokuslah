import type { ReactNode } from 'react';
import { SettingsShell } from '@/components/layout/settings-shell';

/**
 * The settings sidebar lives in the layout, not in each page, so switching
 * settings tabs never unmounts it: the nav rail keeps its state and the
 * content area alone swaps (with the section loading skeleton).
 */
export default function SettingsLayout({ children }: { children: ReactNode }) {
  return <SettingsShell>{children}</SettingsShell>;
}
