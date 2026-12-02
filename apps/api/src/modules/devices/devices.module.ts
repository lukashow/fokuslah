import { Module } from '@nestjs/common';
import { BrowserEnforcementGuard } from '../../common/auth/browser-enforcement.guard';
import { Clock } from '../../common/clock/clock';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { RealtimeModule } from '../../infrastructure/realtime/realtime.module';
import { REALTIME_COMPANION_HANDLER } from '../../infrastructure/realtime/realtime-companion.handler';
import { AuthTokensModule } from '../auth/auth-tokens.module';
import { CompanionOffersController } from './companion-offers.controller';
import { CompanionRepository } from './companion.repository';
import { CompanionService } from './companion.service';
import { CompanionSweepService } from './companion-sweep.service';
import { DevicesController } from './devices.controller';
import { DevicesRepository } from './devices.repository';
import { DevicesService } from './devices.service';

/** Device pairing and registration domain (`devices`): browser devices and camera companions in P1. */
@Module({
  imports: [DatabaseModule, RealtimeModule, AuthTokensModule],
  controllers: [DevicesController, CompanionOffersController],
  providers: [
    BrowserEnforcementGuard,
    DevicesRepository,
    DevicesService,
    CompanionRepository,
    CompanionService,
    CompanionSweepService,
    Clock,
    { provide: REALTIME_COMPANION_HANDLER, useExisting: CompanionService },
  ],
})
export class DevicesModule {}
