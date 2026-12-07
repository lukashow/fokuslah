import { beforeEach, expect, it, vi } from 'vitest';

const fixture = vi.hoisted(() => ({ post: vi.fn() }));

vi.mock('@/lib/api-client', () => ({ api: { POST: fixture.post } }));
vi.mock('../capture', () => ({ ScreenQuotaError: class ScreenQuotaError extends Error {} }));

const { uploadScreen } = await import('./screen-checks');

beforeEach(() => {
  fixture.post.mockReset().mockResolvedValue({
    data: { id: 'check' },
    response: { headers: new Headers() },
  });
});

it('normalizes the capture timestamp before sending multipart data', async () => {
  const image = new Blob([new Uint8Array([255, 216, 255, 217])], { type: 'image/jpeg' });
  await uploadScreen(
    '00000000-0000-4000-8000-000000000001',
    'R6s_bnQaJqoWlKrzAAAE',
    image,
    '2026-12-08T14:00:00+08:00',
    new AbortController().signal,
  );

  const options = fixture.post.mock.calls[0]?.[1] as {
    body: { capturedAt: string };
    bodySerializer: () => FormData;
  };
  expect(options.body.capturedAt).toBe('2026-12-08T06:00:00.000Z');
  const form = options.bodySerializer();
  expect(form.get('capturedAt')).toBe('2026-12-08T06:00:00.000Z');
});
