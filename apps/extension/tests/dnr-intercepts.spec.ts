import { RecordInterceptsSchema } from '@fokuslah/schemas';
import { describe, expect, it, vi } from 'vitest';
import { createInterceptQueue } from '../src/shared/intercepts';

describe('BR-ENF-12 transient intercept batching', () => {
  it('retains only canonical minimal wire events and dedupes per target for 60s', async () => {
    let time = 0;
    const q = createInterceptQueue({ now: () => time, uuid: () => crypto.randomUUID() });
    for (const raw of [
      'www.youtube.com',
      'youtube.com/path',
      'youtube.com?private=1',
      'https://youtube.com',
      '127.0.0.1',
    ])
      expect(q.record(raw)).toBe(false);
    expect(q.record('youtube.com')).toBe(true);
    const send = vi.fn<(body: unknown) => Promise<void>>().mockResolvedValue(undefined);
    await Promise.all([q.flush(send), q.flush(send)]);
    expect(send).toHaveBeenCalledTimes(1);
    const body = RecordInterceptsSchema.parse(send.mock.calls[0]?.[0]);
    expect(body.events).toEqual([
      {
        target: 'youtube.com',
        id: expect.any(String),
        occurredAt: '1970-01-01T00:00:00.000Z',
        platform: 'WEB',
      },
    ]);
    time = 59999;
    expect(q.record('youtube.com')).toBe(false);
    time++;
    expect(q.record('youtube.com')).toBe(true);
  });
  it('retry preserves idempotency keys, and logout clears even a queued dispatch', async () => {
    const q = createInterceptQueue({ now: () => 0, uuid: () => crypto.randomUUID() });
    q.record('example.com');
    const send = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
    await expect(q.flush(send)).rejects.toThrow('offline');
    await q.flush(send);
    expect(send.mock.calls[0]).toEqual(send.mock.calls[1]);
    q.record('youtube.com');
    const flight = q.flush(send);
    q.clear();
    await flight;
    expect(send).toHaveBeenCalledTimes(2);
  });
});
