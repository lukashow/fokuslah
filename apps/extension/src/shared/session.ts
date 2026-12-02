import { ExtensionSessionDisplaySchema, type ExtensionSessionDisplay } from '@fokuslah/schemas';
import type { createApiClient } from '@fokuslah/sdk';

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

/** FR-SES-05: owner command, not a host claim. Propagate the server's transition/readiness verdict. */
export async function commandSession(
  client: ReturnType<typeof createApiClient>,
  id: string,
  action: 'pause' | 'resume' | 'end',
) {
  const params = { path: { id } };
  const result =
    action === 'end'
      ? await client.POST('/focus-sessions/{id}/end', { params, body: {} })
      : action === 'pause'
        ? await client.POST('/focus-sessions/{id}/pause', { params })
        : await client.POST('/focus-sessions/{id}/resume', { params });
  if (!result.data) throw result.error;
  return result.data;
}
