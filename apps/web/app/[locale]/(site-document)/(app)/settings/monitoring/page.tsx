import { ScreenSettings } from '@/features/screen-monitoring/components/screen-settings';
import { SettingsShell } from '@/components/layout/settings-shell';

export default function MonitoringSettingsPage() {
  return (
    <SettingsShell>
      <ScreenSettings />
    </SettingsShell>
  );
}
