import { defineBackground } from 'wxt/utils/define-background';
import { browser } from 'wxt/browser';
import { createNudgePresenter } from '../../../../src/shared/nudge/presenter';

// Discover the disposable QA extension ID. No runtime messages or debug hooks in production.
export default defineBackground(() => {
  // Playwright Firefox cannot navigate privileged moz-extension: documents. Drive only this
  // fixture's synthetic episodes from its own background, using Firefox's real document IDs.
  if (import.meta.env.BROWSER !== 'firefox') return;
  const presenter = createNudgePresenter(() => true);
  let sequence = 0;
  let previousDocument: string | undefined;
  // Disposable capability diagnostics, never a browsing identifier. The test reads this
  // inactive blank tab without navigating/evaluating a privileged extension document.
  const diagnostics = browser.tabs.create({ url: 'about:blank#nudge-qa-ready', active: false });
  const report = async (label: string) => {
    const result = await diagnostics;
    if (result.id !== undefined)
      await browser.tabs.update(result.id, { url: 'about:blank#nudge-qa-' + label, active: false });
  };
  browser.tabs.onUpdated.addListener((id, change, tab) => {
    if (
      change.status !== 'complete' ||
      !tab.url ||
      ![
        'https://nudge.fixture.test/class',
        'https://nudge.fixture.test/denied',
        'https://nudge.fixture.test/stale',
      ].includes(tab.url)
    )
      return;
    const url = tab.url;
    void (async () => {
      const frame = await browser.webNavigation.getFrame({ tabId: id, frameId: 0 });
      const host = await browser.permissions.contains({
        permissions: ['scripting', 'webNavigation'],
        origins: ['https://nudge.fixture.test/*'],
      });
      const [active] = await browser.tabs.query({ active: true, lastFocusedWindow: true });
      const diagnostics = [
        frame?.documentId ? 'doc' : 'no-doc',
        frame?.frameType ?? 'no-type',
        frame?.documentLifecycle ?? 'no-life',
        host ? 'granted' : 'not-granted',
        active?.id === id ? 'active' : 'inactive',
      ];
      if (!frame?.documentId) {
        await report(diagnostics.join('-'));
        return;
      }
      const presented = await presenter.present(
        {
          episodeId: String(++sequence),
          tabId: id,
          url,
          documentId: url.endsWith('/stale') ? (previousDocument ?? 'missing') : frame.documentId,
        },
        () => !url.endsWith('/denied'),
      );
      if (url.endsWith('/class')) previousDocument = frame.documentId;
      await report([...diagnostics, presented ? 'shown' : 'declined'].join('-'));
    })().catch(() => report('fixture-error'));
  });
});
