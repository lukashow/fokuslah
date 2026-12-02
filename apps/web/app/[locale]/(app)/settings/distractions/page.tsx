import { Distractions } from '@/features/screen-monitoring/components/distractions';
import { SettingsShell } from '@/components/layout/settings-shell';

export default function Page() {
  return (
    <SettingsShell>
      <Distractions />
    </SettingsShell>
  );
}
