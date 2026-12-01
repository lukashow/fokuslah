import { Module } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Clock } from '../../common/clock/clock';
import { AuthTokenService } from './auth-token.service';

/**
 * Token verification/issuance without the auth feature graph. Realtime needs it
 * and AuthModule already depends on NotificationsModule → RealtimeModule, so
 * importing AuthModule from RealtimeModule would create a cycle.
 */
@Module({
  providers: [AuthTokenService, JwtService, Clock],
  exports: [AuthTokenService],
})
export class AuthTokensModule {}
