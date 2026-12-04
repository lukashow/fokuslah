import { afterEach, expect, it, vi } from 'vitest';
import { GET, POST } from '@/app/%5F_/auth/[asset]/route';
import { contentSecurityPolicy } from './content-security-policy';

const context = { params: Promise.resolve({ asset: 'handler' }) };
const request = new Request('https://first-party.example/__/auth/handler');

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function enableHelper() {
  vi.stubEnv('FEATURE_FIREBASE_AUTH', 'true');
  vi.stubEnv('NEXT_PUBLIC_FEATURE_FIREBASE_AUTH', 'true');
  vi.stubEnv('FIREBASE_AUTH_PROJECT_ID', 'test-project');
  vi.stubEnv('NEXT_PUBLIC_FIREBASE_PROJECT_ID', 'test-project');
  vi.stubEnv('NEXT_PUBLIC_FIREBASE_API_KEY', 'test-key');
  vi.stubEnv('NEXT_PUBLIC_FIREBASE_APP_ID', 'test-app');
}

function callbackPost(body: ReadableStream<Uint8Array>) {
  const options: RequestInit & { duplex: 'half' } = {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
    duplex: 'half',
  };
  return new Request(request.url, options);
}

it('does not contact Firebase when the broker flags are off', async () => {
  vi.stubEnv('FEATURE_FIREBASE_AUTH', 'false');
  vi.stubEnv('NEXT_PUBLIC_FEATURE_FIREBASE_AUTH', 'false');
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  expect((await GET(request, context)).status).toBe(404);
  expect(fetch).not.toHaveBeenCalled();
});

it('permits the Google Identity Toolkit helper path only on the pinned helper response', async () => {
  enableHelper();
  const fetch = vi.fn().mockResolvedValue(new Response('helper'));
  vi.stubGlobal('fetch', fetch);

  const response = await GET(request, context);
  const upstream = fetch.mock.calls[0]?.[0];
  expect(response.status).toBe(200);
  expect(response.headers.get('Referrer-Policy')).toBe('no-referrer');
  expect(String(upstream)).toBe('https://test-project.firebaseapp.com/__/auth/handler');
  expect(response.headers.get('Content-Security-Policy')).toContain(
    ' https://www.googleapis.com/identitytoolkit/v3/relyingparty/;',
  );
  expect(contentSecurityPolicy('fixture', undefined, false, true)).not.toContain(
    'www.googleapis.com',
  );
  expect(contentSecurityPolicy('fixture', undefined, false)).not.toContain('googleapis.com');
});

it('rejects oversized callback bytes before forwarding the body', async () => {
  enableHelper();
  const upstream = vi.fn();
  vi.stubGlobal('fetch', upstream);
  const cancel = vi.fn();
  const request = callbackPost(
    new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('é'.repeat(8193)));
      },
      cancel,
    }),
  );
  expect((await POST(request, context)).status).toBe(413);
  expect(cancel).toHaveBeenCalledOnce();
  expect(upstream).not.toHaveBeenCalled();
});

it('ends a stalled callback body at the same deadline without forwarding it', async () => {
  enableHelper();
  const upstream = vi.fn();
  vi.stubGlobal('fetch', upstream);
  const deadline = new AbortController();
  vi.spyOn(AbortSignal, 'timeout').mockReturnValue(deadline.signal);
  const cancel = vi.fn();
  const pending = POST(callbackPost(new ReadableStream({ cancel })), context);
  await Promise.resolve();
  deadline.abort();
  expect((await pending).status).toBe(504);
  expect(cancel).toHaveBeenCalledOnce();
  expect(upstream).not.toHaveBeenCalled();
});
