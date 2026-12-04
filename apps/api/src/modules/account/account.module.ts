import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { RealtimeModule } from '../../infrastructure/realtime/realtime.module';
import { RedisModule } from '../../infrastructure/redis/redis.module';
import { StorageModule } from '../../infrastructure/storage/storage.module';
import { Clock } from '../../common/clock/clock';
import { FocusSessionsModule } from '../focus-sessions/focus-sessions.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { UsersModule } from '../users/users.module';
import { FirebaseBrokerModule } from '../auth/firebase-broker';
import { AccountController } from './account.controller';
import { AccountRepository } from './account.repository';
import { AccountService } from './account.service';
import { RetentionQueue } from './retention.queue';
import { RetentionService } from './retention.service';

@Module({
  imports: [
    DatabaseModule,
    RealtimeModule,
    RedisModule,
    StorageModule,
    UsersModule,
    FocusSessionsModule,
    NotificationsModule,
    FirebaseBrokerModule,
  ],
  controllers: [AccountController],
  providers: [AccountRepository, AccountService, RetentionService, RetentionQueue, Clock],
  exports: [RetentionService],
})
export class AccountModule {}
