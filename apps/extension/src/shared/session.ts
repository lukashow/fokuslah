import { ExtensionSessionDisplaySchema, type ExtensionSessionDisplay } from '@fokuslah/schemas';

export function createSessionDisplay(now: () => number) {
  let current: ExtensionSessionDisplay | null = null;
  let offset = 0;
  function update(raw: unknown) {
    const parsed = ExtensionSessionDisplaySchema.safeParse(raw);
    current = parsed.success && parsed.data.status === 'ACTIVE' ? parsed.data : null;
    offset = current ? Date.parse(current.serverTime) - now() : 0;
    return current?.runState === 'RUNNING' && current.currentPhase === 'FOCUS';
  }
  return {
    update,
    read: () => current,
    remaining() {
      if (!current) return null;
      const extra =
        current.runState === 'RUNNING'
          ? Math.max(0, Math.floor((now() + offset - Date.parse(current.runStateChangedAt)) / 1000))
          : 0;
      return Math.max(0, current.phasePlannedSeconds - current.phaseElapsedSeconds - extra);
    },
  };
}
