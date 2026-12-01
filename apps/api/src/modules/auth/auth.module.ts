import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { RedisModule } from '../../infrastructure/redis/redis.module';
import { AuthRepository } from './auth.repository';
import { AuthService } from './auth.service';
import { AuthTokensModule } from './auth-tokens.module';
import { RealtimeModule } from '../../infrastructure/realtime/realtime.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuthController } from './auth.controller';
import { Clock } from '../../common/clock/clock';

@Module({
  imports: [DatabaseModule, RedisModule, NotificationsModule, AuthTokensModule, RealtimeModule],
  controllers: [AuthController],
  providers: [AuthRepository, AuthService, Clock],
  exports: [AuthService, AuthTokensModule, AuthRepository],
})
export class AuthModule {}
