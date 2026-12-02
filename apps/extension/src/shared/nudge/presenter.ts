import { browser } from 'wxt/browser';
import { showNudge } from './banner';

/** Privileged input only. Never construct this from popup IPC, a DNR redirect, or a tab URL. */
export interface ConfirmedEpisode {
  episodeId: string;
  tabId: number;
  documentId: string;
  // Transient exact URL from the bound host, discarded on invalidation. Never log/persist it.
  url: string;
}
/** Must verify current installation/host, consent, nudge preference, SCREEN focus phase,
 * a still-confirmed DISTRACTING_SITE, supported site and BR-SCR-14 eligibility.
 * M7-04 owns this source; without it the production default is no injection. */
export type IsStillEligible = (episode: ConfirmedEpisode) => boolean;

export function createNudgePresenter() {
  let generation = 0;
  let targetTab: number | undefined;
  let lastEpisode: string | undefined;
  let cancel: (() => void) | undefined;
  const clear = () => {
    generation++;
    targetTab = undefined;
    cancel?.();
    cancel = undefined;
  };
  browser.tabs.onActivated.addListener(clear);
  browser.tabs.onUpdated.addListener((tabId, change) => {
    if (tabId === targetTab && (change.url || change.status === 'loading')) clear();
  });
  browser.tabs.onRemoved.addListener((tabId) => {
    if (tabId === targetTab) clear();
  });
  browser.windows.onFocusChanged.addListener(clear);
  browser.permissions.onRemoved.addListener(clear);

  async function present(e: ConfirmedEpisode, current: IsStillEligible): Promise<boolean> {
    if (!current(e) || !e.documentId || !e.episodeId || e.episodeId === lastEpisode) return false;
    clear();
    targetTab = e.tabId;
    const revision = generation;
    const eligible = () => revision === generation && current(e);
    try {
      const url = new URL(e.url);
      if (
        url.protocol !== 'https:' ||
        url.username ||
        url.password ||
        !(await browser.permissions.contains({
          permissions: ['scripting', 'webNavigation'],
          origins: [url.origin + '/*'],
        }))
      )
        return false;
      const [tab] = await browser.tabs.query({ active: true, lastFocusedWindow: true });
      if (
        !eligible() ||
        tab?.id !== e.tabId ||
        tab.incognito !== false ||
        tab.url !== e.url ||
        tab.status !== 'complete'
      )
        return false;
      const frame = await browser.webNavigation.getFrame({ tabId: e.tabId, frameId: 0 });
      if (
        !eligible() ||
        !frame ||
        frame.errorOccurred ||
        frame.url !== e.url ||
        frame.documentId !== e.documentId ||
        frame.frameType !== 'outermost_frame' ||
        frame.documentLifecycle !== 'active'
      )
        return false;
      const channel = 'fokuslah:nudge:' + crypto.randomUUID();
      type Port = Parameters<Parameters<typeof browser.runtime.onConnect.addListener>[0]>[0];
      let port: Port | undefined;
      const onConnect = (incoming: Port) => {
        if (incoming.name !== channel) return;
        const sender = incoming.sender;
        if (
          !eligible() ||
          sender?.id !== browser.runtime.id ||
          sender.frameId !== 0 ||
          sender.tab?.id !== e.tabId ||
          sender.documentId !== e.documentId ||
          sender.tab.incognito !== false ||
          sender.url !== e.url ||
          port
        ) {
          incoming.disconnect();
          return;
        }
        port = incoming;
        incoming.onDisconnect.addListener(clear);
        incoming.postMessage([
          browser.i18n.getMessage('nudgeBannerMessage'),
          browser.i18n.getMessage('nudgeDismiss'),
        ]);
      };
      browser.runtime.onConnect.addListener(onConnect);
      const nav = (details: { tabId: number; frameId: number }) => {
        if (details.tabId === e.tabId && details.frameId === 0) clear();
      };
      const navigation = browser.webNavigation;
      navigation.onBeforeNavigate.addListener(nav);
      navigation.onHistoryStateUpdated.addListener(nav);
      navigation.onReferenceFragmentUpdated.addListener(nav);
      cancel = () => {
        browser.runtime.onConnect.removeListener(onConnect);
        navigation.onBeforeNavigate.removeListener(nav);
        navigation.onHistoryStateUpdated.removeListener(nav);
        navigation.onReferenceFragmentUpdated.removeListener(nav);
        if (port) {
          port.onDisconnect.removeListener(clear);
          port.disconnect();
        }
      };
      if (!eligible()) {
        clear();
        return false;
      }
      lastEpisode = e.episodeId;
      await browser.scripting.executeScript({
        target: { tabId: e.tabId, documentIds: [e.documentId] },
        func: showNudge,
        args: [channel],
      });
      return eligible();
    } catch {
      if (generation === revision) clear();
      return false;
    }
  }
  return { present, clear };
}
