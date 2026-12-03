import { Inject, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { API_ENV, type ApiEnv } from '../../config/env';
import { AppException } from '../errors/app.exception';
import type { CurrentUser } from './current-user.decorator';

/**
 * Platform-aware guard for shared enforcement endpoints (enforcement.md §2):
 * - EXTENSION requires FEATURE_BROWSER_ENFORCEMENT
 * - ANDROID requires FEATURE_ENFORCEMENT
 * - WEB requires FEATURE_BROWSER_ENFORCEMENT or FEATURE_ENFORCEMENT
 */
@Injectable()
export class EnforcementAccessGuard implements CanActivate {
  constructor(@Inject(API_ENV) private readonly env: ApiEnv) {}

  canActivate(ctx: ExecutionContext): boolean {
    const { user } = ctx.switchToHttp().getRequest<{ user?: CurrentUser }>();
    if (!user) throw new AppException('UNAUTHENTICATED');
    if (user.clientType === 'EXTENSION') {
      if (!this.env.FEATURE_BROWSER_ENFORCEMENT) throw new AppException('FEATURE_DISABLED');
      return true;
    }
    if (user.clientType === 'ANDROID') {
      if (!this.env.FEATURE_ENFORCEMENT) throw new AppException('FEATURE_DISABLED');
      return true;
    }
    if (user.clientType === 'WEB') {
      if (!this.env.FEATURE_BROWSER_ENFORCEMENT && !this.env.FEATURE_ENFORCEMENT) {
        throw new AppException('FEATURE_DISABLED');
      }
      return true;
    }
    throw new AppException('FORBIDDEN');
  }
}
