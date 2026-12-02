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
    // Water-habit logs are removed by deleting their check-in (FR-TLS-22), so
    // the direct endpoint only accepts standalone manual logs.
    if (!log || log.habitCheckInId !== null) throw new AppException('NOT_FOUND');
    if (!(await this.repository.delete(userId, id))) throw new AppException('NOT_FOUND');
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
