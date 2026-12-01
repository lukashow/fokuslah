import { isAndroidPresetKind, PRESET_KINDS } from '@fokuslah/shared';
import { isAndroidEnforcementEnabled } from '@/lib/env';
export function availablePresetKinds() {
  return isAndroidEnforcementEnabled()
    ? PRESET_KINDS
    : PRESET_KINDS.filter((kind) => !isAndroidPresetKind(kind));
}
