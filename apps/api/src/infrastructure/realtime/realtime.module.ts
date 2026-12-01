import { Module } from '@nestjs/common';
import { AuthTokensModule } from '../../modules/auth/auth-tokens.module';
import { RedisModule } from '../redis/redis.module';
import { RealtimeEmitter } from './realtime-emitter';
import { RealtimeGateway } from './realtime.gateway';

@Module({
  imports: [RedisModule, AuthTokensModule],
  providers: [RealtimeEmitter, RealtimeGateway],
  exports: [RealtimeEmitter],
})
export class RealtimeModule {}
