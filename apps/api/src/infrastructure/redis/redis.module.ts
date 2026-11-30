import { Inject, Logger, Module, type OnApplicationShutdown } from '@nestjs/common';
import Redis from 'ioredis';
import { API_ENV, type ApiEnv } from '../../config/env';

export const REDIS = Symbol('REDIS');

@Module({
  providers: [
    {
      provide: REDIS,
      inject: [API_ENV],
      useFactory: (env: ApiEnv) => {
        const client = new Redis(env.REDIS_URL, {
          lazyConnect: true,
          connectTimeout: 3000,
          commandTimeout: 3000,
          maxRetriesPerRequest: 1,
        });
        // Never let the library's default error handler print connection details.
        client.on('error', () => Logger.warn('Redis connection unavailable', 'Redis'));
        return client;
      },
    },
  ],
  exports: [REDIS],
})
export class RedisModule implements OnApplicationShutdown {
  constructor(@Inject(REDIS) private readonly client: Redis) {}

  onApplicationShutdown(): void {
    // QUIT would open an unused lazy connection (notably during OpenAPI generation).
    this.client.disconnect();
  }
}
