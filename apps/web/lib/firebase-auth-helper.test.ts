import { afterEach, expect, it, vi } from 'vitest';
import { GET } from '@/app/%5F_/auth/[asset]/route';
import { contentSecurityPolicy } from './content-security-policy';

const context = { params: Promise.resolve({ asset: 'handler' }) };
const request = new Request('https://first-party.example/__/auth/handler');

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it('does not contact Firebase when the broker flags are off', async () => {
  vi.stubEnv('FEATURE_FIREBASE_AUTH', 'false');
  vi.stubEnv('NEXT_PUBLIC_FEATURE_FIREBASE_AUTH', 'false');
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  expect((await GET(request, context)).status).toBe(404);
  expect(fetch).not.toHaveBeenCalled();
});

it('permits the Google Identity Toolkit helper path only on the pinned helper response', async () => {
  vi.stubEnv('FEATURE_FIREBASE_AUTH', 'true');
  vi.stubEnv('NEXT_PUBLIC_FEATURE_FIREBASE_AUTH', 'true');
  vi.stubEnv('FIREBASE_AUTH_PROJECT_ID', 'test-project');
  vi.stubEnv('NEXT_PUBLIC_FIREBASE_PROJECT_ID', 'test-project');
  vi.stubEnv('NEXT_PUBLIC_FIREBASE_API_KEY', 'test-key');
  vi.stubEnv('NEXT_PUBLIC_FIREBASE_APP_ID', 'test-app');
  const fetch = vi.fn().mockResolvedValue(new Response('helper'));
  vi.stubGlobal('fetch', fetch);

  const response = await GET(request, context);
  const upstream = fetch.mock.calls[0]?.[0];
  expect(response.status).toBe(200);
  expect(String(upstream)).toBe('https://test-project.firebaseapp.com/__/auth/handler');
  expect(response.headers.get('Content-Security-Policy')).toContain(
    ' https://www.googleapis.com/identitytoolkit/v3/relyingparty/;',
  );
  expect(contentSecurityPolicy('fixture', undefined, false, true)).not.toContain(
    'www.googleapis.com',
  );
  expect(contentSecurityPolicy('fixture', undefined, false)).not.toContain('googleapis.com');
});
