/** Standalone ISOLATED-world function; never read or send anything from the page. */
export function showNudge(channel: string) {
  if (window !== window.top || document.visibilityState !== 'visible') return;
  const port = chrome.runtime.connect({ name: channel });
  let host: HTMLDivElement | undefined;
  function hide() {
    host?.remove();
    host = undefined;
    window.removeEventListener('pagehide', finish);
    document.removeEventListener('visibilitychange', visibility);
  }
  function finish() {
    hide();
    port.disconnect();
  }
  function visibility() {
    if (document.visibilityState !== 'visible') finish();
  }
  port.onDisconnect.addListener(hide);
  port.onMessage.addListener((labels: unknown) => {
    if (
      host ||
      !Array.isArray(labels) ||
      labels.length !== 2 ||
      typeof labels[0] !== 'string' ||
      typeof labels[1] !== 'string' ||
      document.visibilityState !== 'visible'
    )
      return;
    host = document.createElement('div');
    host.style.cssText =
      'all:initial!important;position:fixed!important;top:12px!important;right:12px!important;z-index:2147483647!important';
    const root = host.attachShadow({ mode: 'closed' });
    const panel = document.createElement('aside');
    panel.setAttribute('role', 'status');
    panel.style.cssText =
      'font:16px system-ui;color:#fff;background:#172554;padding:12px;border-radius:8px';
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = labels[1];
    button.addEventListener('click', finish, { once: true });
    panel.append(document.createTextNode(labels[0] + ' '), button);
    root.append(panel);
    document.documentElement.append(host);
  });
  window.addEventListener('pagehide', finish, { once: true });
  document.addEventListener('visibilitychange', visibility);
}
