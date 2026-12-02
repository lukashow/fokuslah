import {
  ScreenBoundSchema,
  ScreenObserveSchema,
  ScreenPrivacyRequestSchema,
  ScreenReadinessRequestSchema,
  ScreenReleaseSchema,
  type ExtensionActiveTab,
  type ExtensionPrivacy,
} from '@fokuslah/schemas';
import { lookupPublicTabRoute } from '@fokuslah/shared';
import {
  assessActivePage,
  hostChallenge,
  isFocusHost,
  type FocusedWindow,
  type TabObservation,
} from './page-eligibility';
import { liveContext, type ContextPort } from './live-context';

type Frame = { tab: TabObservation; win: FocusedWindow | null };
// Public article namespace and public discovery landing pages, independent of
// the optional title taxonomy. A video identifier does not establish visibility.
function knownOrdinary(raw: string) {
  const route = lookupPublicTabRoute(raw);
  if (route && route.pageType !== 'video') return true;
  return raw === 'https://stackoverflow.com/tour' || raw === 'https://github.com/about';
}
type Send = {
  'extension:pair': { challenge: string; deviceId: string };
  'extension:presence': { deviceId: string };
  'screen:release': { bindingId: string };
  'extension:privacy': ExtensionPrivacy;
  'extension:active-tab': ExtensionActiveTab;
};
export interface ScreenPort {
  webOrigin: string;
  identity(): string | null;
  frame(pairOnly?: boolean): Promise<Frame>;
  readiness(): Promise<ExtensionPrivacy['readiness']>;
  isHostTab(id: number): Promise<boolean>;
  isPrivate(domain: string): boolean | undefined;
  send<K extends keyof Send>(key: K, body: Send[K]): void;
  clearNudges(): void;
  now(): number;
  consumeDocumentProof?: ContextPort['consume'];
}
/** No offline queue or browsing history. All tab/window reads are local. The server, not
 * this worker, verifies ownership and grants the right to report one SCREEN focus interval. */
export function createBoundTab(port: ScreenPort) {
  let binding: string | null = null,
    hostTab: number | null = null,
    observing: string | null = null;
  let pending: { challenge: string; tabId: number } | null = null,
    boundChallenge: string | null = null;
  let epoch = 0,
    generation = 0,
    activeTabId: number | undefined,
    lastDomainAt = -Infinity;
  let readiness: ExtensionPrivacy['readiness'] = 'ERROR';
  let privacyState: ExtensionPrivacy['privacy'] = 'UNKNOWN';
  let observedDomain: string | null = null;
  let lastReceipt: { at: string; generation: number } | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  function reset() {
    ++epoch;
    binding = null;
    pending = null;
    boundChallenge = null;
    hostTab = null;
    observing = null;
    generation = 0;
    activeTabId = undefined;
    clearTimeout(timer);
    privacyState = 'UNKNOWN';
    observedDomain = null;
    lastReceipt = null;
    readiness = 'ERROR';
    port.clearNudges();
  }
  function release() {
    if (binding && port.identity()) port.send('screen:release', { bindingId: binding });
    reset();
  }
  function publish(privacy: ExtensionPrivacy['privacy']) {
    privacyState = privacy;
    lastReceipt = null;
    if (privacy !== 'ELIGIBLE') observedDomain = null;
    if (binding && port.identity())
      port.send('extension:privacy', {
        bindingId: binding,
        generation: ++generation,
        readiness,
        privacy,
      });
  }
  async function refresh(invalidate = true) {
    const current = ++epoch,
      deviceId = port.identity();
    clearTimeout(timer);
    if (!deviceId) return;
    if (invalidate && binding) {
      port.clearNudges();
      publish('UNKNOWN');
    }
    try {
      const [{ tab, win }, ready] = await Promise.all([port.frame(!binding), port.readiness()]);
      if (current !== epoch || port.identity() !== deviceId) return;
      readiness = ready;
      activeTabId = tab.id;
      const challenge = hostChallenge(tab, win, port.webOrigin);
      if (!binding && !challenge) pending = null;
      if (
        challenge &&
        tab.id !== undefined &&
        pending?.challenge !== challenge &&
        boundChallenge !== challenge
      ) {
        pending = { challenge, tabId: tab.id };
        port.send('extension:pair', { deviceId, challenge });
      }
      if (!binding) return;
      const page = assessActivePage(tab, win, port.webOrigin, port.isPrivate, knownOrdinary);
      observedDomain = observing && page.privacy === 'ELIGIBLE' ? page.domain : null;
      publish(page.privacy);
      if (observing && ready === 'READY' && page.privacy === 'ELIGIBLE' && page.domain) {
        const time = port.now(),
          gap = 500 - (time - lastDomainAt); // extension:active-tab ≤2/s
        if (gap > 0) {
          // Do not buffer a URL or even a domain. Read current state anew when capacity returns.
          timer = setTimeout(() => {
            void refresh(false);
          }, gap);
        } else {
          lastDomainAt = time;
          const at = new Date(time).toISOString();
          port.send('extension:active-tab', {
            domain: page.domain,
            at,
            sessionId: observing,
          });
          lastReceipt = { at, generation };
        }
      }
    } catch {
      if (current === epoch) publish('UNKNOWN');
    }
  }
  const currentRequest = (r: { bindingId: string; sessionId: string; generation: number }) =>
    !!port.identity() &&
    r.bindingId === binding &&
    r.sessionId === observing &&
    r.generation === generation &&
    privacyState === 'ELIGIBLE' &&
    readiness === 'READY';
  async function verifyPrivacy(raw: unknown) {
    const parsed = ScreenPrivacyRequestSchema.safeParse(raw);
    if (!parsed.success || !currentRequest(parsed.data)) return null;
    const { tabAt } = parsed.data;
    const matchesReceipt = () =>
      tabAt === undefined || (lastReceipt?.generation === generation && lastReceipt.at === tabAt);
    if (!matchesReceipt()) return null;
    const before = epoch;
    try {
      const [{ tab, win }, ready] = await Promise.all([port.frame(), port.readiness()]);
      if (before !== epoch || !currentRequest(parsed.data) || !matchesReceipt()) return null;
      const page = assessActivePage(tab, win, port.webOrigin, port.isPrivate, knownOrdinary);
      if (
        ready !== 'READY' ||
        tab.id !== activeTabId ||
        page.privacy !== 'ELIGIBLE' ||
        page.domain !== observedDomain
      ) {
        readiness = ready;
        publish(page.privacy === 'ELIGIBLE' ? 'UNKNOWN' : page.privacy);
        return null;
      }
      return { requestId: parsed.data.requestId, ok: true as const };
    } catch {
      if (before === epoch && currentRequest(parsed.data)) publish('UNKNOWN');
      return null;
    }
  }
  return {
    refresh,
    lostPermission() {
      readiness = 'PERMISSION';
      void refresh();
    },
    release,
    reset,
    verifyPrivacy,
    async verifyReady(raw: unknown) {
      const value = ScreenReadinessRequestSchema.safeParse(raw),
        ownerDevice = port.identity(),
        host = hostTab;
      if (!value.success || !ownerDevice || host === null || value.data.bindingId !== binding)
        return null;
      try {
        const [ready, same] = await Promise.all([port.readiness(), port.isHostTab(host)]);
        if (
          !same ||
          ready !== 'READY' ||
          ownerDevice !== port.identity() ||
          host !== hostTab ||
          value.data.bindingId !== binding
        )
          return null;
        return { requestId: value.data.requestId, ok: true as const };
      } catch {
        return null;
      }
    },
    context: (raw: unknown) =>
      liveContext(raw, {
        webOrigin: port.webOrigin,
        frame: port.frame,
        isPrivate: port.isPrivate,
        consume: port.consumeDocumentProof,
        current: currentRequest,
      }),
    focusChanged(windowId: number) {
      if (windowId < 0) {
        ++epoch;
        clearTimeout(timer);
        port.clearNudges();
        publish('UNKNOWN');
      } else void refresh();
    },
    connect() {
      reset();
      const deviceId = port.identity();
      if (deviceId) {
        port.send('extension:presence', { deviceId });
        void refresh(false);
      }
    },
    bound(raw: unknown) {
      const msg = ScreenBoundSchema.safeParse(raw);
      if (!msg.success || !pending || pending.challenge !== msg.data.challenge || !port.identity())
        return;
      binding = msg.data.bindingId;
      boundChallenge = pending.challenge;
      hostTab = pending.tabId;
      pending = null;
      observing = null;
      generation = 0;
      readiness = 'ERROR';
      privacyState = 'UNKNOWN';
      observedDomain = null;
      void refresh(false);
    },
    observe(raw: unknown) {
      const msg = ScreenObserveSchema.safeParse(raw);
      if (!msg.success || msg.data.bindingId !== binding || observing === msg.data.sessionId)
        return;
      observing = msg.data.sessionId;
      void refresh();
    },
    released(raw: unknown) {
      const msg = ScreenReleaseSchema.safeParse(raw);
      if (msg.success && msg.data.bindingId === binding) reset();
    },
    updated(id: number, tab: TabObservation) {
      if (hostTab === id && tab.url && !isFocusHost(tab.url, port.webOrigin)) {
        release();
        return;
      }
      if (
        pending?.tabId === id &&
        (!tab.url || !tab.url.endsWith('#fk-screen=' + pending.challenge))
      )
        pending = null;
      if (tab.active === true || activeTabId === id) void refresh();
    },
    removed(id: number) {
      if (pending?.tabId === id) pending = null;
      if (hostTab === id) release();
      else if (activeTabId === id) void refresh();
    },
    heartbeat() {
      const deviceId = port.identity();
      if (binding && deviceId) port.send('extension:presence', { deviceId });
    },
  };
}
