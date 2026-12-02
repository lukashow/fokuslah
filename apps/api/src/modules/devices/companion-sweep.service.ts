import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { API_ENV, type ApiEnv } from '../../config/env';
import { CompanionService } from './companion.service';

/** architecture/api.md §7 `companion-offer-expiry`: every minute. */
export const COMPANION_SWEEP_INTERVAL_MS = 60_000;

/**
 * Closes expired Companion Offers (FR-DEV-09) and revokes companions whose bind window
 * lapsed or whose bound session ended (BR-PAIR-03). Like the session watchdog, a plain
 * interval guarded by `WORKERS_ENABLED`: two indexed updates do not justify a queue worker.
 */
@Injectable()
export class CompanionSweepService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(CompanionSweepService.name);
  private timer?: ReturnType<typeof setInterval>;

  constructor(
    private readonly companions: CompanionService,
    @Inject(API_ENV) private readonly env: ApiEnv,
  ) {}

  onApplicationBootstrap(): void {
    if (!this.env.WORKERS_ENABLED || this.env.OPENAPI_GENERATE) return;
    this.timer = setInterval(() => {
      void this.run().catch(() => this.logger.error('Companion sweep failed'));
    }, COMPANION_SWEEP_INTERVAL_MS);
    this.timer.unref?.();
  }

  onApplicationShutdown(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async run(): Promise<void> {
    await this.companions.expireOffers();
    await this.companions.revokeStale();
  }
}
