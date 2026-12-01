import { afterEach, expect, it, vi } from 'vitest';
import { PRESET_KINDS, isAndroidPresetKind } from '@fokuslah/shared';
import { availablePresetKinds } from './available-preset-kinds';
afterEach(() => vi.unstubAllEnvs());
it.each([undefined, 'false', '0'])('hides Android kinds when the flag is %s', (flag) => {
  vi.stubEnv('NEXT_PUBLIC_FEATURE_ENFORCEMENT', flag);
  expect(availablePresetKinds()).toEqual(PRESET_KINDS.filter((k) => !isAndroidPresetKind(k)));
});
it.each(['true', '1'])('includes both Android kinds only when enabled (%s)', (flag) => {
  vi.stubEnv('NEXT_PUBLIC_FEATURE_ENFORCEMENT', flag);
  expect(availablePresetKinds()).toEqual(PRESET_KINDS);
});
