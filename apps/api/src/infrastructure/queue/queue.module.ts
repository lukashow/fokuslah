import { BullModule, BullRegistrar } from '@nestjs/bullmq';
import { Inject, Module, type OnApplicationBootstrap } from '@nestjs/common';
import type Redis from 'ioredis';
import { API_ENV, type ApiEnv } from '../../config/env';
import { REDIS, RedisModule } from '../redis/redis.module';

// Each feature will register its queues/processors as it lands. Installing just
// the root options starts neither Redis connections nor workers during codegen.
@Module({
  imports: [
    BullModule.forRootAsync({
      imports: [RedisModule],
      inject: [REDIS],
      extraOptions: { manualRegistration: true },
      useFactory: (redis: Redis) => ({
        connection: { ...redis.options, maxRetriesPerRequest: null, commandTimeout: undefined },
        defaultJobOptions: { removeOnFail: 1000 },
      }),
    }),
    BullModule.registerQueue(), // Make the registrar available without creating any queues.
  ],
})
export class QueueModule implements OnApplicationBootstrap {
  constructor(
    @Inject(API_ENV) private readonly env: ApiEnv,
    private readonly registrar: BullRegistrar,
  ) {}

  onApplicationBootstrap(): void {
    if (this.env.WORKERS_ENABLED && !this.env.OPENAPI_GENERATE) this.registrar.register();
  }
}
