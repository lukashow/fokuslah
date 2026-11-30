import { Module } from '@nestjs/common';
import { RedisModule } from '../redis/redis.module';
import { RealtimeEmitter } from './realtime-emitter';
import { RealtimeGateway } from './realtime.gateway';

@Module({
  imports: [RedisModule],
  providers: [RealtimeEmitter, RealtimeGateway],
  exports: [RealtimeEmitter],
})
export class RealtimeModule {}
