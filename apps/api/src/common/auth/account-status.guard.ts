import { Inject, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type Redis from 'ioredis';
import type { Request } from 'express';
import { REDIS } from '../../infrastructure/redis/redis.module';
import {
  ALLOW_PENDING_DELETION,
  ALLOW_UNVERIFIED,
  type CurrentUser,
} from './current-user.decorator';
import { AuthRepository } from '../../modules/auth/auth.repository';
import { AppException } from '../errors/app.exception';

type AuthenticatedRequest = Request & { user?: CurrentUser };

/** Deletion requests take effect without waiting for token expiry (§2.1). */
const STATUS_CACHE_SECONDS = 60;

/**
 * Status gates from permissions.md §2 — applied after JwtAuthGuard.
 * The cached check happens at most once per minute per user.
 */
@Injectable()
export class AccountStatusGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly repository: AuthRepository,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = request.user;
    if (!user) return true; // public route; JwtAuthGuard already allowed it

    const allowUnverified = this.reflector.getAllAndOverride<boolean>(ALLOW_UNVERIFIED, [
      context.getHandler(),
      context.getClass(),
    ]);
    const allowPendingDeletion = this.reflector.getAllAndOverride<boolean>(ALLOW_PENDING_DELETION, [
      context.getHandler(),
      context.getClass(),
    ]);

    const cacheKey = `fokuslah:status:${user.id}`;
    let status: string | null = await this.redis.get(cacheKey);
    if (status === null) {
      const row = await this.repository.findUserStatus(user.id);
      status = row ?? 'DELETED';
      await this.redis.set(cacheKey, status, 'EX', STATUS_CACHE_SECONDS);
    }
    if (status === 'DELETED') throw new AppException('UNAUTHENTICATED');

    if (status === 'PENDING_VERIFICATION' && !allowUnverified) {
      throw new AppException('AUTH_EMAIL_NOT_VERIFIED');
    }
    if (status === 'PENDING_DELETION' && !allowPendingDeletion) {
      throw new AppException('ACCOUNT_PENDING_DELETION');
    }
    // Keep the token claim current for downstream decorators.
    if (user.status !== status) user.status = status as CurrentUser['status'];
    return true;
  }
}
