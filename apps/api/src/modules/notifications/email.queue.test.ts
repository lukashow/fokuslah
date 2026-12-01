import type { Job, Queue } from 'bullmq';
import { describe, expect, it, vi } from 'vitest';
import { parseEnv } from '../../config/env';
import { EMAIL_JOB, NotificationEmailProcessor, NotificationEmailQueue } from './email.queue';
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

function build(workers: boolean, send = vi.fn().mockResolvedValue(undefined)) {
  const add = vi.fn().mockResolvedValue({});
  const email = { send } as unknown as NotificationEmailService;
  const queue = new NotificationEmailQueue(
    { add } as unknown as Queue<NotificationEmail>,
    envWith(workers),
    email,
  );
  return { queue, add, send, email };
}

describe('NotificationEmailQueue', () => {
  it('enqueues a job with five retries and exponential backoff (NR-09)', async () => {
    const { queue, add, send } = build(true);
    await queue.enqueue(payload);

    expect(send).not.toHaveBeenCalled();
    expect(add).toHaveBeenCalledWith(
      EMAIL_JOB,
      payload,
      expect.objectContaining({
        attempts: 6,
        backoff: { type: 'exponential', delay: 1000 },
      }),
    );
  });

  it('sends inline when workers are disabled so tests and codegen keep mail', async () => {
    const { queue, add, send } = build(false);
    await queue.enqueue(payload);

    expect(add).not.toHaveBeenCalled();
    expect(send).toHaveBeenCalledWith(payload);
  });

  it('never lets a delivery failure escape the caller', async () => {
    const send = vi.fn().mockRejectedValue(new Error('smtp down'));
    const { queue } = build(false, send);
    await expect(queue.enqueue(payload)).resolves.toBeUndefined();
  });
});

describe('NotificationEmailProcessor', () => {
  it('sends the job payload through the email service', async () => {
    const send = vi.fn().mockResolvedValue(undefined);
    const processor = new NotificationEmailProcessor({
      send,
    } as unknown as NotificationEmailService);

    await processor.process({ data: payload } as Job<NotificationEmail>);
    expect(send).toHaveBeenCalledWith(payload);
  });
});
