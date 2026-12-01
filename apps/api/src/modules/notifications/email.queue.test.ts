import type { Queue, Worker } from 'bullmq';
import type Redis from 'ioredis';
import { describe, expect, it, vi } from 'vitest';
import { parseEnv } from '../../config/env';
import { EMAIL_JOB, NotificationEmailQueue } from './email.queue';
import type { NotificationEmailService, NotificationEmail } from './email.service';

const payload: NotificationEmail = {
  to: 'student@example.test',
  locale: 'ms',
  type: 'EMAIL_VERIFICATION',
  link: 'https://app.example.test/ms/verify-email?token=abc',
};

const envWith = (workers: boolean) =>
  parseEnv({
    DATABASE_URL: 'postgresql://localhost/db',
    REDIS_URL: 'redis://localhost:6379',
    JWT_ACCESS_SECRET: 'q'.repeat(32),
    WORKERS_ENABLED: workers ? 'true' : 'false',
  });

const redis = { options: { host: '127.0.0.1', port: 6379 } } as unknown as Redis;

class FakeEmailQueue extends NotificationEmailQueue {
  readonly add = vi.fn().mockResolvedValue({});
  readonly workerClose = vi.fn().mockResolvedValue(undefined);
  readonly queueClose = vi.fn().mockResolvedValue(undefined);

  protected override createQueue(): Queue<NotificationEmail> {
    return { add: this.add, close: this.queueClose } as unknown as Queue<NotificationEmail>;
  }

  protected override createWorker(): Worker<NotificationEmail> {
    return { close: this.workerClose } as unknown as Worker<NotificationEmail>;
  }
}

function build(workers: boolean, send = vi.fn().mockResolvedValue(undefined)) {
  const email = { send } as unknown as NotificationEmailService;
  return { queue: new FakeEmailQueue(envWith(workers), redis, email), send };
}

describe('NotificationEmailQueue', () => {
  it('enqueues a job with five retries and exponential backoff (NR-09)', async () => {
    const { queue } = build(true);
    queue.onApplicationBootstrap();
    await queue.enqueue(payload);

    expect(queue.add).toHaveBeenCalledWith(
      EMAIL_JOB,
      payload,
      expect.objectContaining({ attempts: 6, backoff: { type: 'exponential', delay: 1000 } }),
    );
  });

  it('sends inline when workers are disabled and starts no queue', async () => {
    const { queue, send } = build(false);
    queue.onApplicationBootstrap();
    await queue.enqueue(payload);

    expect(queue.add).not.toHaveBeenCalled();
    expect(send).toHaveBeenCalledWith(payload);
  });

  it('never lets a delivery failure escape the caller', async () => {
    const send = vi.fn().mockRejectedValue(new Error('smtp down'));
    const { queue } = build(false, send);
    await expect(queue.enqueue(payload)).resolves.toBeUndefined();
  });

  it('closes the worker and queue on shutdown', async () => {
    const { queue } = build(true);
    queue.onApplicationBootstrap();
    await queue.onApplicationShutdown();

    expect(queue.workerClose).toHaveBeenCalled();
    expect(queue.queueClose).toHaveBeenCalled();
  });
});
