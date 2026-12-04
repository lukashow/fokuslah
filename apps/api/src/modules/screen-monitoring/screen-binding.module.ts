import { Module } from '@nestjs/common';
import { ScreenBinding } from './screen-binding';
import { Clock } from '../../common/clock/clock';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { RedisModule } from '../../infrastructure/redis/redis.module';
import { RealtimeModule } from '../../infrastructure/realtime/realtime.module';
import { ScreenBindingStore } from './screen-binding-store';
import { ScreenSessionAccessRepository } from './screen-session-access.repository';
import { ScreenPairing } from './screen-pairing';

@Module({
  imports: [DatabaseModule, RedisModule, RealtimeModule],
  providers: [
    ScreenBinding,
    ScreenBindingStore,
    ScreenPairing,
    ScreenSessionAccessRepository,
    Clock,
  ],
  exports: [ScreenBinding, ScreenSessionAccessRepository],
})
export class ScreenBindingModule {}
