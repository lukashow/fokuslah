import { describe, expect, it, vi } from 'vitest';
import { FakeClock } from '../../../common/clock/clock';
import type { AccountRepository } from '../account.repository';
import type { StorageService } from '../../../infrastructure/storage/storage.service';
import type { FirebaseBroker } from '../../auth/firebase-broker';
import { RetentionService } from '../retention.service';

const NOW = new Date('2026-12-02T00:00:00.000Z');

function build() {
  const repository = {
    expireExports: vi
      .fn()
      .mockResolvedValue([{ id: 'export-1', userId: 'user-1', storedObjectId: 'object-1' }]),
    unverifiedBefore: vi.fn().mockResolvedValue(['user-1']),
    dueForPurge: vi.fn().mockResolvedValue(['user-2']),
    storedObjectIds: vi.fn().mockResolvedValue(['object-2']),
    purgeIfDue: vi.fn().mockResolvedValue(true),
    runRetention: vi.fn().mockResolvedValue({ notifications: 4 }),
  };
  const storage = {
    delete: vi.fn().mockResolvedValue(undefined),
    deleteFiles: vi.fn().mockResolvedValue(undefined),
    purgeDeleted: vi.fn().mockResolvedValue(2),
  };
  const service = new RetentionService(
    repository as unknown as AccountRepository,
    storage as unknown as StorageService,
    new FakeClock(NOW),
    {} as FirebaseBroker,
  );
  return { service, repository, storage };
}

describe('RetentionService', () => {
  it('expires exports, purges due users with files and runs table retention', async () => {
    const { service, repository, storage } = build();
    const report = await service.run(NOW);
    expect(storage.delete).toHaveBeenCalledWith('object-1', 'user-1');
    expect(repository.purgeIfDue).toHaveBeenCalledWith('user-1', NOW, expect.any(Function));
    expect(repository.purgeIfDue).toHaveBeenCalledWith('user-2', NOW, expect.any(Function));
    expect(storage.deleteFiles).toHaveBeenCalledWith(['object-2']);
    expect(report).toMatchObject({ purgedUsers: 2, purgedExports: 1, purgedFiles: 2 });
    expect(report.retention).toEqual({ notifications: 4 });
  });

  it('does not touch files for an export without an object', async () => {
    const { service, repository, storage } = build();
    repository.expireExports.mockResolvedValue([
      { id: 'export-1', userId: 'user-1', storedObjectId: null },
    ]);
    await service.run(NOW);
    expect(storage.delete).not.toHaveBeenCalled();
  });
});
