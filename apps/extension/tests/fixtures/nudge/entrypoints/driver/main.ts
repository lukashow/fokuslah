import { browser } from 'wxt/browser';
import { createNudgePresenter } from '../../../../../src/shared/nudge/presenter';

const presenter = createNudgePresenter(() => true);
// A private test extension page, not web-accessible. No page-supplied or external messages.
export const testDriver = {
  clear: presenter.clear,
  async confirm(episodeId: string, eligible: boolean, stale: boolean) {
    const [tab] = await browser.tabs.query({ active: true, lastFocusedWindow: true });
    if (tab?.id === undefined || tab.url !== 'https://nudge.fixture.test/class') return false;
    const frame = await browser.webNavigation.getFrame({ tabId: tab.id, frameId: 0 });
    if (!frame?.documentId) return false;
    return presenter.present(
      {
        episodeId,
        tabId: tab.id,
        url: tab.url,
        documentId: stale ? 'expired-evidence' : frame.documentId,
      },
      () => eligible,
    );
  },
};
Object.assign(window, { qaNudge: testDriver });
