import { afterEach, expect, it, vi } from 'vitest';
import { MailpitClient } from './mailpit';

afterEach(() => vi.unstubAllGlobals());

it('finds test messages by recipient and reads only the requested ID', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ messages: [{ ID: 'message-123' }] }))
    .mockResolvedValueOnce(new Response('test mail'));
  vi.stubGlobal('fetch', fetch);
  const mailbox = new MailpitClient('http://mailpit:8025');
  const ids = await mailbox.messageIds('test@example.test');
  expect(ids).toEqual(['message-123']);
  expect(fetch.mock.calls[0][0].searchParams.get('query')).toBe('to:test@example.test');
  expect(await mailbox.readRaw(ids[0])).toBe('test mail');
  expect(fetch.mock.calls[1][0].href).toBe('http://mailpit:8025/api/v1/message/message-123/raw');
});

it('fails visibly if Mailpit is unavailable', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 503 })));
  await expect(new MailpitClient().messageIds('test@example.test')).rejects.toThrow('503');
});
