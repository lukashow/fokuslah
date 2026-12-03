import { Module } from '@nestjs/common';
import { AndroidEnforcementGuard } from '../../common/auth/android-enforcement.guard';
import { BrowserEnforcementGuard } from '../../common/auth/browser-enforcement.guard';
import { Clock } from '../../common/clock/clock';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { RealtimeModule } from '../../infrastructure/realtime/realtime.module';
import { REALTIME_COMPANION_HANDLER } from '../../infrastructure/realtime/realtime-companion.handler';
import { REALTIME_DEVICE_PRESENCE_HANDLER } from '../../infrastructure/realtime/realtime-device-presence.handler';
import { AuthTokensModule } from '../auth/auth-tokens.module';
import { CompanionOffersController } from './companion-offers.controller';
import { CompanionRepository } from './companion.repository';
import { CompanionService } from './companion.service';
import { CompanionSweepService } from './companion-sweep.service';
import { DevicePresenceService } from './device-presence.service';
import { DevicesController } from './devices.controller';
import { DevicesRepository } from './devices.repository';
import { DevicesService } from './devices.service';
import { PairingCodesController } from './pairing-codes.controller';
import { PairingCodesRepository } from './pairing-codes.repository';
import { PairingCodesService } from './pairing-codes.service';

/** Device pairing and registration domain (`devices`): browser devices, Android registration, lockdown codes and camera companions in P1. */
@Module({
  imports: [DatabaseModule, RealtimeModule, AuthTokensModule],
  controllers: [DevicesController, CompanionOffersController, PairingCodesController],
  providers: [
    AndroidEnforcementGuard,
    BrowserEnforcementGuard,
    DevicesRepository,
    DevicesService,
    DevicePresenceService,
    CompanionRepository,
    CompanionService,
    CompanionSweepService,
    PairingCodesRepository,
    PairingCodesService,
    Clock,
    { provide: REALTIME_COMPANION_HANDLER, useExisting: CompanionService },
    { provide: REALTIME_DEVICE_PRESENCE_HANDLER, useExisting: DevicePresenceService },
  ],
  exports: [DevicesRepository],
})
export class DevicesModule {}
