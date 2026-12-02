import { Module } from '@nestjs/common';
import { Clock } from '../../common/clock/clock';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { RealtimeModule } from '../../infrastructure/realtime/realtime.module';
import { REALTIME_COMPANION_HANDLER } from '../../infrastructure/realtime/realtime-companion.handler';
import { AuthTokensModule } from '../auth/auth-tokens.module';
import { CompanionOffersController } from './companion-offers.controller';
import { CompanionRepository } from './companion.repository';
import { CompanionService } from './companion.service';
import { CompanionSweepService } from './companion-sweep.service';

/** Device pairing domain (`devices`): Companion Offers and camera companions in P1. */
@Module({
  imports: [DatabaseModule, RealtimeModule, AuthTokensModule],
  controllers: [CompanionOffersController],
  providers: [
    CompanionRepository,
    CompanionService,
    CompanionSweepService,
    Clock,
    { provide: REALTIME_COMPANION_HANDLER, useExisting: CompanionService },
  ],
})
export class DevicesModule {}
