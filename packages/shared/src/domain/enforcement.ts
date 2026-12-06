import { ENFORCEMENT_FOCUS_VALIDITY_MINUTES } from '../constants/limits';
import type {
  AndroidNotificationSuppressionMode,
  DistractionTargetType,
  ENFORCEMENT_OVERRIDE_KINDS,
  Locale,
  PauseReason,
  RunState,
  SessionPhase,
  WEB_STRATEGIES,
} from '../enums';

type Strategy = (typeof WEB_STRATEGIES)[number];
type Kind = (typeof ENFORCEMENT_OVERRIDE_KINDS)[number];
export const DEFAULT_WEB_ENFORCEMENT_SETTINGS = {
  focusModeEnabled: false,
  webStrategy: 'BLOCKLIST',
  dailyAccountabilityEnabled: false,
} as const;
export const DEFAULT_ANDROID_ENFORCEMENT_SETTINGS = {
  androidFocusEnabled: false,
  androidDailyEnabled: false,
  suppressNotifications: true,
  notificationSuppressionMode: 'BLOCKED_APPS' as AndroidNotificationSuppressionMode,
} as const;
export const EMERGENCY_UNLOCK_PHRASES = {
  en: 'I choose to break my focus',
  ms: 'Saya memilih untuk menghentikan fokus saya',
  'zh-CN': '我选择中断专注',
} as const satisfies Record<Locale, string>;

type Session = {
  id: string;
  phase: SessionPhase;
  runState: RunState;
  pauseReason?: PauseReason | null;
  endsAtEstimate?: Date;
};
type Override = { kind: Kind; startedAt: Date; endsAt: Date; focusSessionId: string | null };
type AndroidRules = {
  focusEnabled: boolean;
  dailyEnabled: boolean;
  suppressNotifications: boolean;
  notificationSuppressionMode?: AndroidNotificationSuppressionMode;
  rules: readonly {
    packageName: string;
    blockDuringFocus: boolean;
    blockBeforeDailyGoal: boolean;
  }[];
  systemCritical: readonly string[];
};
export type EnforcementInput = {
  version: number;
  settings: {
    focusModeEnabled: boolean;
    webStrategy: Strategy;
    dailyAccountabilityEnabled: boolean;
  };
  /** Active session only, including breaks/manual pauses. */
  session: Session | null;
  daily: { progressMinutes: number; targetMinutes: number | null; nextMidnight: Date };
  targets: readonly {
    type: DistractionTargetType;
    value: string;
    blockInFocusMode: boolean;
    blockUntilDailyGoal: boolean;
  }[];
  allowedDomains: readonly string[];
  /** Exclude temporary overrides already ended by a resume/new focus phase. */
  overrides: readonly Override[];
  /** Omit when Android enforcement is disabled; its policy must not leak to the browser. */
  android?: AndroidRules;
};

export function canTemporarilyUnlock(
  session: Pick<Session, 'phase' | 'runState' | 'pauseReason'> | null,
): boolean {
  return (
    !!session &&
    (session.phase !== 'FOCUS' || (session.runState === 'PAUSED' && session.pauseReason === 'USER'))
  );
}
const sorted = (items: readonly string[]) => [...new Set(items)].sort();

function androidPolicy(policy: AndroidRules | undefined, focus: boolean, daily: boolean) {
  const f = !!policy?.focusEnabled && focus,
    d = !!policy?.dailyEnabled && daily;
  const notificationSuppressionMode: AndroidNotificationSuppressionMode =
    policy?.notificationSuppressionMode ??
    DEFAULT_ANDROID_ENFORCEMENT_SETTINGS.notificationSuppressionMode;
  if (!policy || (!f && !d))
    return {
      active: false,
      blockedPackages: [],
      suppressNotifications: false,
      notificationSuppressionMode,
    };
  const critical = new Set(policy.systemCritical);
  const blocked = policy.rules
    .filter((p) => (f && p.blockDuringFocus) || (d && p.blockBeforeDailyGoal))
    .map((p) => p.packageName)
    .filter((pkg) => !critical.has(pkg));
  return {
    active: true,
    blockedPackages: sorted(blocked),
    suppressNotifications: f && policy.suppressNotifications,
    notificationSuppressionMode,
  };
}

/** Stateless BR-ENF-01…09 calculation; the caller supplies normalized rules, owner-local
 * day bounds, a monotonic version and the authoritative clock. No DB/framework imports. */
export function computeEnforcementState(input: EnforcementInput, now: Date) {
  const { settings, session, daily } = input;
  const active = input.overrides
    .filter((o) => +o.startedAt <= +now && +now < +o.endsAt)
    .sort((a, b) => +b.endsAt - +a.endsAt);
  const emergency = active.find((o) => o.kind === 'EMERGENCY_UNLOCK');
  const unlock =
    emergency ??
    active.find(
      (o) =>
        o.kind === 'TEMPORARY_UNLOCK' &&
        !!session &&
        session.id === o.focusSessionId &&
        canTemporarilyUnlock(session),
    );
  const sessionActive = !!session && !unlock;
  const dailyGoalUnmet =
    daily.targetMinutes !== null && daily.progressMinutes < daily.targetMinutes && !emergency;
  const webFocus = settings.focusModeEnabled && sessionActive;
  const webDaily = settings.dailyAccountabilityEnabled && dailyGoalUnmet;
  const androidFocus = !!input.android?.focusEnabled && sessionActive;
  const androidDaily = !!input.android?.dailyEnabled && dailyGoalUnmet;
  const focus = webFocus || androidFocus;
  const dailyActive = webDaily || androidDaily;
  const mode: 'OFF' | Strategy = webFocus ? settings.webStrategy : webDaily ? 'BLOCKLIST' : 'OFF';
  const blockedDomains = sorted(
    input.targets
      .filter(
        (t) =>
          t.type === 'DOMAIN' &&
          ((webFocus && mode === 'BLOCKLIST' && t.blockInFocusMode) ||
            (webDaily && t.blockUntilDailyGoal)),
      )
      .map((t) => t.value),
  );
  const allowedDomains =
    mode === 'ALLOWLIST'
      ? sorted(input.allowedDomains.filter((d) => !blockedDomains.includes(d)))
      : [];
  // A merged lease cannot outlive its earliest active boundary. Disabled state is safe at midnight.
  const boundaries: number[] = [];
  if (focus) boundaries.push(+now + ENFORCEMENT_FOCUS_VALIDITY_MINUTES * 60000);
  if (dailyActive) boundaries.push(+daily.nextMidnight);
  if (unlock) boundaries.push(+unlock.endsAt);
  return {
    version: input.version,
    computedAt: now.toISOString(),
    validUntil: new Date(
      boundaries.length ? Math.min(...boundaries) : +daily.nextMidnight,
    ).toISOString(),
    focusLock: {
      active: focus,
      ...(focus && session
        ? {
            sessionId: session.id,
            ...(session.endsAtEstimate
              ? { endsAtEstimate: session.endsAtEstimate.toISOString() }
              : {}),
          }
        : {}),
    },
    dailyLock: {
      active: dailyActive,
      progressMinutes: daily.progressMinutes,
      targetMinutes: daily.targetMinutes,
    },
    ...(unlock ? { unlock: { kind: unlock.kind, endsAt: unlock.endsAt.toISOString() } } : {}),
    web: { mode, blockedDomains, allowedDomains },
    android: androidPolicy(input.android, sessionActive, dailyGoalUnmet),
  };
}
type Policy = ReturnType<typeof computeEnforcementState>;
/** Offline lease expiry is exclusive; ignore out-of-order pushes, never extend a cached lease. */
export function isFreshEnforcementState(
  state: Pick<Policy, 'version' | 'validUntil'>,
  now: Date,
  previousVersion?: number,
) {
  return (
    Date.parse(state.validUntil) > +now &&
    (previousVersion === undefined || state.version > previousVersion)
  );
}

/** Reference semantics for BR-ENF-03/04; M7-03 maps these to DNR. Network-free, no retention.
 * First-party hosts and non-web schemes are always allowed, including browser/extension pages. */
export function isWebNavigationBlocked(
  state: Pick<Policy, 'web' | 'version' | 'validUntil'>,
  now: Date,
  url: URL,
  mainFrame: boolean,
  firstPartyHosts: readonly string[],
) {
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (
    !mainFrame ||
    !isFreshEnforcementState(state, now) ||
    state.web.mode === 'OFF' ||
    !['https:', 'http:'].includes(url.protocol) ||
    firstPartyHosts.some((h) => h.toLowerCase() === host)
  )
    return false;
  const matches = (domain: string) => host === domain || host.endsWith('.' + domain);
  return (
    state.web.blockedDomains.some(matches) ||
    (state.web.mode === 'ALLOWLIST' && !state.web.allowedDomains.some(matches))
  );
}
