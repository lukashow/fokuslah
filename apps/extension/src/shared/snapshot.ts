import type { EnforcementState } from '@fokuslah/schemas';
import type { PopupSnapshot, BlockedSnapshot } from './messages';

export function launcherStatus(
  access: boolean | null,
  registered: boolean,
  connected: boolean,
): PopupSnapshot['status'] {
  if (access === false) return 'permissionNeeded';
  return access && registered && connected ? 'connected' : 'disconnected';
}

// An unverified page receives neither a timer nor an unlock capability.
export function blockedSnapshot(
  state: EnforcementState | undefined,
  domain: string | null,
  currentRedirect: boolean,
  registered: boolean,
  remainingSeconds: number | null,
): BlockedSnapshot {
  const active =
    !!state &&
    (!!domain || currentRedirect) &&
    state.web.mode !== 'OFF' &&
    (state.focusLock.active || state.dailyLock.active);
  return {
    kind: 'BLOCKED_VIEW',
    active,
    unlockAvailable: active && registered,
    blockedDomain: domain,
    remainingSeconds: active && domain ? remainingSeconds : null,
  };
}
