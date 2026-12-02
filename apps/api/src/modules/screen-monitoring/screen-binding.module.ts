import { Module } from '@nestjs/common';
import { ScreenBinding } from './screen-binding';
import { Clock } from '../../common/clock/clock';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { RedisModule } from '../../infrastructure/redis/redis.module';
import { RealtimeModule } from '../../infrastructure/realtime/realtime.module';
import { EnforcementAckRepository } from '../enforcement/enforcement-ack.repository';
import { ScreenBindingStore } from './screen-binding-store';
import { ScreenSessionAccessRepository } from './screen-session-access.repository';
import { ScreenPairing } from './screen-pairing';
import { ScreenLossObserver } from './screen-loss-observer';
import { ScreenLossRecovery, ScreenLossRecords } from './screen-loss-recovery';
import { RedisScreenLossRecords } from './screen-loss-redis';

@Module({
  imports: [DatabaseModule, RedisModule, RealtimeModule],
  providers: [
    ScreenBinding,
    ScreenBindingStore,
    ScreenPairing,
    ScreenLossObserver,
    ScreenLossRecovery,
    RedisScreenLossRecords,
    { provide: ScreenLossRecords, useExisting: RedisScreenLossRecords },
    ScreenSessionAccessRepository,
    EnforcementAckRepository,
    Clock,
  ],
  exports: [ScreenBinding, ScreenSessionAccessRepository, ScreenLossRecovery],
})
export class ScreenBindingModule {}
