import { createHash } from 'node:crypto';
import { Global, Module, type ExecutionContext } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ThrottlerStorageRedisService } from '@nest-lab/throttler-storage-redis';
import { LoggerModule } from 'nestjs-pino';
import { ZodSerializerInterceptor } from 'nestjs-zod';
import type { Redis } from 'ioredis';
import type { Request } from 'express';
import { ApiConfigModule } from './config/env.module';
import { API_ENV, type ApiEnv } from './config/env';
import { REDIS, RedisModule } from './infrastructure/redis/redis.module';
import { AppExceptionFilter } from './common/errors/app-exception.filter';
import { JwtAuthGuard } from './common/auth/jwt-auth.guard';
import { AccountStatusGuard } from './common/auth/account-status.guard';
import { AUTH_ROUTE_THROTTLERS } from './modules/auth/auth-rate-limit.decorator';
import { AUTHENTICATED_GLOBAL_PER_MINUTE, ANONYMOUS_GLOBAL_PER_IP_PER_MINUTE } from '@fokuslah/shared';
import { Clock } from './common/clock/clock';
import { logOptions } from './common/logging';
import { RequestValidationPipe } from './common/pipes/request-validation.pipe';
import { AuthModule } from './modules/auth/auth.module';

type ClientRequest = Request & { user?: { id: string } };
const client = (context: ExecutionContext) => context.switchToHttp().getRequest<ClientRequest>();

const clientBudget = (context: ExecutionContext) =>
  client(context).user ? AUTHENTICATED_GLOBAL_PER_MINUTE : ANONYMOUS_GLOBAL_PER_IP_PER_MINUTE;

@Global()
@Module({
  imports: [
    ApiConfigModule,
    AuthModule,
    RedisModule,
    LoggerModule.forRootAsync({
      imports: [ApiConfigModule],
      inject: [API_ENV],
      useFactory: (env: ApiEnv) => ({ pinoHttp: logOptions(env) }),
    }),
    ThrottlerModule.forRootAsync({
      imports: [RedisModule],
      inject: [REDIS],
      useFactory: (redis: Redis) => ({
        storage: new ThrottlerStorageRedisService(redis),
        // Never key limits by caller-supplied headers. M1 supplies the verified user.
        getTracker: (_req, context) => {
          const req = client(context);
          return req.user ? 'user:' + req.user.id : 'ip:' + (req.ip ?? req.socket.remoteAddress);
        },
        throttlers: [
          {
            name: 'global',
            ttl: 60_000,
            limit: clientBudget,
            generateKey: (_context, tracker) =>
              createHash('sha256')
                .update('fokuslah:global:' + tracker)
                .digest('hex'),
          },
          // Native default keys include the controller/handler. A stricter route never
          // consumes another route's allowance, but both still debit the global budget.
          { name: 'default', ttl: 60_000, limit: clientBudget },
          // FR-AUTH-12 named auth throttlers. The guard only evaluates configured
          // names, so they must be declared here; route metadata supplies the
          // per-route limits and each is skipped on undecorated routes.
          ...AUTH_ROUTE_THROTTLERS,
        ],
      }),
    }),
  ],
  providers: [
    Clock,
    // Authentication first: the throttler keys authenticated budgets by user id.
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: AccountStatusGuard },
    { provide: APP_PIPE, useClass: RequestValidationPipe },
    { provide: APP_INTERCEPTOR, useClass: ZodSerializerInterceptor },
    { provide: APP_FILTER, useClass: AppExceptionFilter },
  ],
  exports: [Clock],
})
export class BoundaryModule {}
