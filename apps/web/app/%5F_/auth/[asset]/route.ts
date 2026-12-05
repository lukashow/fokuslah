import {
  firebaseAuthEmulatorUrl,
  firebaseBrowserEnabled,
  isFirebaseAuthDemoProject,
} from '@/lib/firebase-auth-boundary';

// The only Firebase hosting surface in our origin. No session cookies, bearer tokens or referrers go upstream.
const allowedAssets = new Set(['handler', 'handler.js', 'iframe', 'iframe.js', 'experiments.js']);
const providers = new Set(['https://accounts.google.com', 'https://github.com']);
const projectId = /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/;
const maxFormBytes = 16_384;
const boundary = [
  "default-src 'none'",
  "script-src 'self' 'unsafe-inline' https://www.gstatic.com https://apis.google.com",
  "connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://apis.google.com https://www.googleapis.com/identitytoolkit/v3/relyingparty/",
  "style-src 'unsafe-inline'",
  "img-src 'self' data:",
  "frame-src 'self' https://accounts.google.com",
  "frame-ancestors 'self'",
  "form-action 'self' https://accounts.google.com https://github.com",
  "base-uri 'none'",
].join('; ');

type RouteContext = { params: Promise<{ asset: string }> };

async function readForm(request: Request, signal: AbortSignal) {
  if (Number(request.headers.get('content-length')) > maxFormBytes) return null;
  if (!request.body) return undefined;
  const reader = request.body.getReader();
  const cancel = () => void reader.cancel().catch(() => undefined);
  signal.addEventListener('abort', cancel, { once: true });
  const bytes = new Uint8Array(maxFormBytes);
  let length = 0;
  try {
    for (;;) {
      signal.throwIfAborted();
      const chunk = await reader.read();
      signal.throwIfAborted();
      if (chunk.done) return bytes.subarray(0, length);
      if (length + chunk.value.byteLength > maxFormBytes) return null;
      bytes.set(chunk.value, length);
      length += chunk.value.byteLength;
    }
  } finally {
    signal.removeEventListener('abort', cancel);
    cancel();
    reader.releaseLock();
  }
}

async function proxy(request: Request, context: RouteContext): Promise<Response> {
  const { asset } = await context.params;
  const project = process.env.FIREBASE_AUTH_PROJECT_ID;
  if (
    !firebaseBrowserEnabled() ||
    firebaseAuthEmulatorUrl() !== undefined ||
    isFirebaseAuthDemoProject() ||
    process.env.FEATURE_FIREBASE_AUTH !== 'true' ||
    !project ||
    !projectId.test(project) ||
    project !== process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
    !allowedAssets.has(asset)
  )
    return new Response(null, { status: 404 });

  const incoming = new URL(request.url);
  const upstream = new URL('/__/auth/' + asset, 'https://' + project + '.firebaseapp.com');
  upstream.search = incoming.search;
  const type = request.headers.get('content-type');
  if (request.method === 'POST' && !type?.startsWith('application/x-www-form-urlencoded'))
    return new Response(null, { status: 415 });
  const deadline = AbortSignal.timeout(10_000);
  const signal = AbortSignal.any([request.signal, deadline]);
  try {
    const input = request.method === 'POST' ? await readForm(request, signal) : undefined;
    if (input === null) return new Response(null, { status: 413 });
    const result = await fetch(upstream, {
      method: request.method,
      body: input,
      headers: type ? { 'Content-Type': type } : undefined,
      redirect: 'manual',
      cache: 'no-store',
      signal,
    });
    const headers = new Headers({
      'Cache-Control': 'no-store',
      'Content-Security-Policy': boundary,
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
    });
    const destination = result.headers.get('location');
    if (destination) {
      const url = new URL(destination, upstream);
      if (
        url.origin === upstream.origin &&
        allowedAssets.has(url.pathname.replace('/__/auth/', '')) &&
        url.pathname.startsWith('/__/auth/')
      ) {
        headers.set('Location', url.pathname + url.search + url.hash);
      } else if (providers.has(url.origin)) headers.set('Location', url.href);
      else return new Response(null, { status: 502, headers });
    }
    const mime = result.headers.get('content-type');
    if (mime) headers.set('Content-Type', mime);
    return new Response(result.body, { status: result.status, headers });
  } catch {
    return new Response(null, {
      status: deadline.aborted ? 504 : 502,
      headers: { 'Cache-Control': 'no-store' },
    });
  }
}

export const GET = proxy;
export const POST = proxy;
