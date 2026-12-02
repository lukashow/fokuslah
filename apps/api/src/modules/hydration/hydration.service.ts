import { Injectable } from '@nestjs/common';
import type {
  CreateHydrationLogInput,
  HydrationLog,
  HydrationSummary,
  HydrationSummaryQuery,
} from '@fokuslah/schemas';
import { AppException } from '../../common/errors/app.exception';
import { Clock } from '../../common/clock/clock';
import { localDateIn } from '../users/users.rules';
import { HydrationRepository, type HydrationLogRow } from './hydration.repository';

@Injectable()
export class HydrationService {
  constructor(
    private readonly repository: HydrationRepository,
    private readonly clock: Clock,
  ) {}

  async create(userId: string, input: CreateHydrationLogInput): Promise<HydrationLog> {
    const localDate = await this.today(userId);
    const row = await this.repository.create(userId, {
      habitCheckInId: null,
      loggedAt: this.clock.now(),
      localDate,
      amountMl: input.amountMl,
    });
    return this.toLog(row);
  }

  async summary(userId: string, query: HydrationSummaryQuery): Promise<HydrationSummary> {
    const localDate = query.date ?? (await this.today(userId));
    return this.repository.summary(userId, localDate);
  }

  async remove(userId: string, id: string): Promise<void> {
    const log = await this.repository.findById(userId, id);
    if (!log || !(await this.deleteLog(userId, log))) throw new AppException('NOT_FOUND');
  }

  private async deleteLog(userId: string, log: HydrationLogRow): Promise<boolean> {
    if (log.habitCheckInId) {
      const removed = await this.repository.deleteLinkedCheckIn(userId, log.habitCheckInId);
      if (removed) return true;
    }
    return this.repository.delete(userId, log.id);
  }

  private async today(userId: string): Promise<string> {
    const timezone = (await this.repository.userTimezone(userId)) ?? 'UTC';
    return localDateIn(timezone, this.clock.now());
  }

  private toLog(row: HydrationLogRow): HydrationLog {
    return {
      id: row.id,
      habitCheckInId: row.habitCheckInId,
      loggedAt: row.loggedAt,
      localDate: row.localDate,
      amountMl: row.amountMl,
    } as unknown as HydrationLog;
  }
}
