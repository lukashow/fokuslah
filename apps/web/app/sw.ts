/// <reference lib="webworker" />

const worker = globalThis as unknown as ServiceWorkerGlobalScope;
const CACHE = 'fokuslah-shell-v1';
const OFFLINE = '/en/offline';

// Never skip waiting automatically: an update must not replace the worker
// during a focus session. The page asks the user, then messages SKIP_WAITING.
worker.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll([OFFLINE, '/icons/app-192.png'])),
  );
});
worker.addEventListener('activate', (event) => {
  event.waitUntil(worker.clients.claim());
});
worker.addEventListener('message', (event: ExtendableMessageEvent) => {
  if ((event.data as { type?: string } | undefined)?.type === 'SKIP_WAITING') {
    event.waitUntil(worker.skipWaiting());
  }
});

worker.addEventListener('fetch', (event: FetchEvent) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  // Never intercept API responses, frames or third-party assets.
  if (url.origin !== worker.location.origin || url.pathname.startsWith('/api/')) return;
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => {
        const cached = await caches.match(OFFLINE);
        return (
          cached ??
          new Response('Offline', { status: 503, headers: { 'content-type': 'text/plain' } })
        );
      }),
    );
    return;
  }
  if (
    url.pathname.startsWith('/_next/static/') ||
    url.pathname.startsWith('/models/') ||
    url.pathname.startsWith('/sounds/')
  ) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ??
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              void caches.open(CACHE).then((cache) => cache.put(request, copy));
            }
            return response;
          }),
      ),
    );
  }
});

interface PushPayload {
  title: string;
  body: string;
  deepLink: string;
  tag: string;
}

worker.addEventListener('push', (event: PushEvent) => {
  if (!event.data) return;
  let payload: PushPayload;
  try {
    payload = event.data.json() as PushPayload;
  } catch {
    return;
  }
  event.waitUntil(
    worker.registration.showNotification(payload.title, {
      body: payload.body,
      tag: payload.tag,
      icon: '/icons/app-192.png',
      badge: '/icons/app-192.png',
      data: { deepLink: payload.deepLink },
    }),
  );
});

worker.addEventListener('notificationclick', (event: NotificationEvent) => {
  event.notification.close();
  const deepLink =
    (event.notification.data as { deepLink?: string } | undefined)?.deepLink ?? '/dashboard';
  event.waitUntil(
    (async () => {
      const url = new URL(deepLink, worker.location.origin);
      // Only same-origin paths are valid deep links.
      const target =
        url.origin === worker.location.origin && url.pathname.startsWith('/')
          ? url.href
          : new URL('/dashboard', worker.location.origin).href;
      const windows = await worker.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of windows) {
        if ('focus' in client) {
          await client.focus();
          if ('navigate' in client) await client.navigate(target);
          return;
        }
      }
      await worker.clients.openWindow(target);
    })(),
  );
});
