/// <reference lib="webworker" />

const worker = globalThis as unknown as ServiceWorkerGlobalScope;

// Do not skip waiting: a future update must not replace the worker during a focus session.
// No fetch handler or Cache API here. Navigation, authenticated API responses and frames
// are never intercepted or cached. Push and offline fallback belong to M6-04.
worker.addEventListener('activate', (event) => {
  event.waitUntil(worker.clients.claim());
});
