import { Module } from '@nestjs/common';
import { Clock } from '../../common/clock/clock';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { RealtimeModule } from '../../infrastructure/realtime/realtime.module';
import { RedisModule } from '../../infrastructure/redis/redis.module';
import { EnforcementStateService } from './enforcement-state.service';
import { EnforcementStateReader } from './enforcement-state.reader';
import { EnforcementVersions } from './enforcement-versions';
import { EnforcementRefreshQueue } from './enforcement-refresh.queue';
import { EnforcementRefreshWorker } from './enforcement-refresh.worker';

@Module({
  imports: [DatabaseModule, RedisModule, RealtimeModule],
  providers: [
    Clock,
    EnforcementStateService,
    EnforcementStateReader,
    EnforcementVersions,
    EnforcementRefreshQueue,
    EnforcementRefreshWorker,
  ],
  exports: [EnforcementStateService],
})
export class EnforcementStateModule {}
