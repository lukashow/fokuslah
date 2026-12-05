import { Injectable, Logger } from '@nestjs/common';
import { Clock } from '../../common/clock/clock';
import { StorageService } from '../../infrastructure/storage/storage.service';
import { FirebaseBroker } from '../auth/firebase-broker';
import { AccountRepository } from './account.repository';

export interface RetentionReport {
  retention: Record<string, number>;
  purgedUsers: number;
  purgedExports: number;
  purgedFiles: number;
}

/** BR-DATA-02 / UL-03/06: nightly retention and hard deletion. */
@Injectable()
export class RetentionService {
  private readonly logger = new Logger(RetentionService.name);

  constructor(
    private readonly repository: AccountRepository,
    private readonly storage: StorageService,
    private readonly clock: Clock,
    private readonly firebase: FirebaseBroker,
  ) {}

  async run(now = this.clock.now()): Promise<RetentionReport> {
    const expired = await this.repository.expireExports(now);
    for (const row of expired) {
      if (row.storedObjectId) await this.storage.delete(row.storedObjectId, row.userId);
    }
    let purgedUsers = 0;
    for (const userId of [
      ...(await this.repository.unverifiedBefore(now)),
      ...(await this.repository.dueForPurge(now)),
    ]) {
      const files = await this.repository.storedObjectIds(userId);
      try {
        if (
          !(await this.repository.purgeIfDue(userId, now, (uid) =>
            this.firebase.deleteIdentity(uid),
          ))
        )
          continue;
      } catch {
        // The pending row and UID are retained for the next run. Never log provider errors.
        this.logger.warn('Account purge deferred; will retry on next retention run.');
        continue;
      }
      await this.storage.deleteFiles(files);
      purgedUsers += 1;
    }
    const retention = await this.repository.runRetention(now);
    const purgedFiles = await this.storage.purgeDeleted();
    this.logger.log(
      `Retention completed: ${purgedUsers} users, ${expired.length} exports, ${purgedFiles} files`,
    );
    return { retention, purgedUsers, purgedExports: expired.length, purgedFiles };
  }
}
