import type Redis from 'ioredis';
import type { Queue, Worker } from 'bullmq';
import { describe, expect, it, vi } from 'vitest';
import { parseEnv } from '../../../config/env';
import { EMAIL_JOB, NotificationEmailQueue, type EmailJob } from '../email.queue';
import type { NotificationEmailService } from '../email.service';
import type { NotificationsRepository } from '../notifications.repository';

const job: EmailJob = {
  userId: 'user-1',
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

  protected override createQueue(): Queue<EmailJob> {
    return { add: this.add, close: this.queueClose } as unknown as Queue<EmailJob>;
  }

  protected override createWorker(): Worker<EmailJob> {
    return { close: this.workerClose } as unknown as Worker<EmailJob>;
  }
}

function build(
  workers: boolean,
  options: { send?: ReturnType<typeof vi.fn>; recipient?: unknown } = {},
) {
  const send = options.send ?? vi.fn().mockResolvedValue(undefined);
  const repository = {
    findRecipient: vi
      .fn()
      .mockResolvedValue(
        options.recipient === undefined
          ? { email: 'student@example.test', locale: 'ms' }
          : options.recipient,
      ),
  };
  return {
    queue: new FakeEmailQueue(
      envWith(workers),
      redis,
      { send } as unknown as NotificationEmailService,
      repository as unknown as NotificationsRepository,
    ),
    send,
    repository,
  };
}

describe('NotificationEmailQueue', () => {
  it('enqueues ids and a link with retries, retaining nothing after completion (NR-09)', async () => {
    const { queue } = build(true);
    queue.onApplicationBootstrap();
    await queue.enqueue(job);

    expect(queue.add).toHaveBeenCalledWith(
      EMAIL_JOB,
      job,
      expect.objectContaining({
        attempts: 6,
        backoff: { type: 'exponential', delay: 1000 },
        removeOnComplete: true,
        removeOnFail: true,
      }),
    );
    // No recipient address or rendered copy lives in the job payload.
    expect(JSON.stringify(job)).not.toContain('student@example.test');
    expect(JSON.stringify(job)).not.toContain('<p');
  });

  it('sends inline when workers are disabled and starts no queue', async () => {
    const { queue, send, repository } = build(false);
    queue.onApplicationBootstrap();
    await queue.enqueue(job);

    expect(queue.add).not.toHaveBeenCalled();
    expect(repository.findRecipient).toHaveBeenCalledWith('user-1');
    expect(send).toHaveBeenCalledWith({
      to: 'student@example.test',
      locale: 'ms',
      type: 'EMAIL_VERIFICATION',
      link: 'https://app.example.test/ms/verify-email?token=abc',
    });
  });

  it('never lets a delivery failure escape the caller', async () => {
    const send = vi.fn().mockRejectedValue(new Error('smtp down'));
    const { queue } = build(false, { send });
    await expect(queue.enqueue(job)).resolves.toBeUndefined();
  });

  it('drops a job whose user no longer has a recipient', async () => {
    const { queue, send } = build(false, { recipient: null });
    await queue.enqueue(job);
    expect(send).not.toHaveBeenCalled();
  });

  it('closes the worker and queue on shutdown', async () => {
    const { queue } = build(true);
    queue.onApplicationBootstrap();
    await queue.onApplicationShutdown();

    expect(queue.workerClose).toHaveBeenCalled();
    expect(queue.queueClose).toHaveBeenCalled();
  });
});
