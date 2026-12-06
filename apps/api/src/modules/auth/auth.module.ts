import { Module, type OnModuleInit } from '@nestjs/common';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { RedisModule } from '../../infrastructure/redis/redis.module';
import { AuthRepository } from './auth.repository';
import { FirebaseBrokerModule } from './firebase-broker';
import { AuthService } from './auth.service';
import { AuthTokensModule } from './auth-tokens.module';
import { RealtimeModule } from '../../infrastructure/realtime/realtime.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuthController } from './auth.controller';
import { FirebaseLinkingController } from './firebase-linking.controller';
import { FirebaseLinkingService } from './firebase-linking.service';
import { Clock } from '../../common/clock/clock';
import { hashToken } from './auth-token.service';
import { setRefreshSessionProbe } from './auth-rate-limit.decorator';

@Module({
  imports: [
    DatabaseModule,
    RedisModule,
    NotificationsModule,
    AuthTokensModule,
    RealtimeModule,
    FirebaseBrokerModule,
  ],
  controllers: [AuthController, FirebaseLinkingController],
  providers: [AuthRepository, AuthService, FirebaseLinkingService, Clock],
  exports: [AuthService, AuthTokensModule, AuthRepository],
})
export class AuthModule implements OnModuleInit {
  constructor(
    private readonly repository: AuthRepository,
    private readonly clock: Clock,
  ) {}

  /** CR-0021: the refresh throttler doubles its budget for a live session. */
  onModuleInit(): void {
    setRefreshSessionProbe(async (token: string) => {
      const session = await this.repository.findSessionByRefreshHash(hashToken(token));
      return (
        session !== undefined &&
        session.revokedAt === null &&
        session.expiresAt.getTime() > this.clock.now().getTime()
      );
    });
  }
}
