import type { EnforcementState, ExtensionSessionDisplay } from '@fokuslah/schemas';
import type { Snapshot } from './messages';

/** Project the effective policy, never the private owner state, onto a public redirect. */
export function projectSnapshot(input: {
  blocked: boolean;
  currentRedirect?: boolean;
  domain: string | null;
  state?: EnforcementState;
  signedIn: boolean;
  registered: boolean;
  connected: boolean;
  optedIn: boolean;
  nudgeAccountEnabled: boolean;
  enforcementAvailable: boolean;
  session: ExtensionSessionDisplay | null;
  remainingSeconds: number | null;
}): Snapshot {
  const { blocked, domain, signedIn, registered, connected, optedIn, session, remainingSeconds } =
    input;
  const s = blocked && !domain && !input.currentRedirect ? undefined : input.state;
  // A temporary unlock releases focus only. The server's daily web policy still applies.
  const active = !!s && s.web.mode !== 'OFF' && (s.focusLock.active || s.dailyLock.active);
  return {
    signedIn: !blocked && signedIn,
    enforcementAvailable: !blocked && signedIn && registered && input.enforcementAvailable,
    sessionId: blocked ? null : (session?.id ?? null),
    connected: !blocked && connected,
    goal: blocked ? null : (session?.name ?? null),
    phase:
      blocked || !session
        ? null
        : session.runState === 'RUNNING'
          ? session.currentPhase
          : session.runState,
    remainingSeconds: !blocked || (active && !!domain) ? remainingSeconds : null,
    active,
    strictMode: (!blocked || !!domain) && active && s?.web.mode === 'ALLOWLIST',
    validUntil: blocked ? null : (s?.validUntil ?? null),
    domainCount: blocked ? 0 : (s?.web.blockedDomains.length ?? 0),
    blockedDomains: blocked ? [] : (s?.web.blockedDomains ?? []),
    nudge: !blocked && optedIn,
    nudgeAccountEnabled:
      !blocked && signedIn && registered && input.enforcementAvailable && input.nudgeAccountEnabled,
    unlockAvailable: active && registered,
    focusLock: !blocked && !!s?.focusLock.active,
    dailyLock: !blocked && !!s?.dailyLock.active,
    overrideEndsAt: blocked ? null : (s?.unlock?.endsAt ?? null),
    progressMinutes: blocked ? null : (s?.dailyLock.progressMinutes ?? null),
    targetMinutes: blocked ? null : (s?.dailyLock.targetMinutes ?? null),
    blockedDomain: blocked ? domain : null,
  };
}
