import { describe, expect, it, vi } from 'vitest';
import { FakeClock } from '../../../common/clock/clock';
import type { HydrationRepository } from '../hydration.repository';
import { HydrationService } from '../hydration.service';

const NOW = new Date('2026-12-02T08:00:00.000Z');

function build() {
  const repository = {
    userTimezone: vi.fn().mockResolvedValue('Asia/Kuala_Lumpur'),
    create: vi.fn().mockResolvedValue({
      id: 'log-1',
      userId: 'user-1',
      habitCheckInId: null,
      loggedAt: NOW,
      localDate: '2026-12-02',
      amountMl: 250,
      createdAt: NOW,
    }),
    summary: vi.fn().mockResolvedValue({ totalMl: 250, count: 1 }),
    findById: vi.fn(),
    delete: vi.fn().mockResolvedValue(true),
  };
  const service = new HydrationService(
    repository as unknown as HydrationRepository,
    new FakeClock(NOW),
  );
  return { service, repository };
}

describe('HydrationService', () => {
  it('logs a manual glass on the user local date', async () => {
    const { service, repository } = build();
    const log = await service.create('user-1', { amountMl: 250 });
    expect(repository.create).toHaveBeenCalledWith('user-1', {
      habitCheckInId: null,
      loggedAt: NOW,
      localDate: '2026-12-02',
      amountMl: 250,
    });
    expect(log.habitCheckInId).toBeNull();
  });

  it('defaults the summary date to the user local today', async () => {
    const { service, repository } = build();
    await service.summary('user-1', {});
    expect(repository.summary).toHaveBeenCalledWith('user-1', '2026-12-02');
  });

  it('removes a manual log directly', async () => {
    const { service, repository } = build();
    repository.findById.mockResolvedValue({ id: 'log-1', habitCheckInId: null });
    await service.remove('user-1', 'log-1');
    expect(repository.delete).toHaveBeenCalledWith('user-1', 'log-1');
  });

  it('rejects deleting a log written by a check-in', async () => {
    const { service, repository } = build();
    repository.findById.mockResolvedValue({ id: 'log-1', habitCheckInId: 'check-in-1' });
    await expect(service.remove('user-1', 'log-1')).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(repository.delete).not.toHaveBeenCalled();
  });

  it('rejects an unknown log', async () => {
    const { service, repository } = build();
    repository.findById.mockResolvedValue(undefined);
    await expect(service.remove('user-1', 'missing')).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });
});
