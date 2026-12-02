/** A content-free stop signal, never a share/consent grant or a source of positive eligibility. */
const channels = new Map<string, { channel: BroadcastChannel; listeners: number }>();
function notify(event: string) {
  window.dispatchEvent(new Event(event));
  if (typeof BroadcastChannel !== 'undefined') {
    const local = channels.get(event);
    if (local) local.channel.postMessage(null);
    else {
      const channel = new BroadcastChannel(event);
      channel.postMessage(null);
      channel.close();
    }
  }
}
function listen(event: string, stop: () => void) {
  window.addEventListener(event, stop);
  let entry = channels.get(event);
  if (!entry && typeof BroadcastChannel !== 'undefined') {
    entry = { channel: new BroadcastChannel(event), listeners: 0 };
    entry.channel.onmessage = () => window.dispatchEvent(new Event(event));
    channels.set(event, entry);
  }
  if (entry) entry.listeners++;
  return () => {
    window.removeEventListener(event, stop);
    if (entry && --entry.listeners === 0) {
      entry.channel.close();
      channels.delete(event);
    }
  };
}
export const notifyScreenStop = () => notify('fokuslah:stop-screen');
export const listenScreenStop = (fn: () => void) => listen('fokuslah:stop-screen', fn);
export const notifyEnrichmentStop = () => notify('fokuslah:stop-enrichment');
export const listenEnrichmentStop = (fn: () => void) => listen('fokuslah:stop-enrichment', fn);
export const notifyTargetChange = () => notify('fokuslah:invalidate-screen-targets');
export const listenTargetChange = (fn: () => void) =>
  listen('fokuslah:invalidate-screen-targets', fn);
