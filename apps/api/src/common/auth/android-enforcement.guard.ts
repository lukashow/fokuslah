import { Inject, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { API_ENV, type ApiEnv } from '../../config/env';
import { AppException } from '../errors/app.exception';
import type { CurrentUser } from './current-user.decorator';

/** Android enforcement, app rules, and lockdown pairing codes stay hidden until FEATURE_ENFORCEMENT is enabled. */
@Injectable()
export class AndroidEnforcementGuard implements CanActivate {
  constructor(@Inject(API_ENV) private readonly env: ApiEnv) {}

  canActivate(ctx: ExecutionContext): boolean {
    const { user } = ctx.switchToHttp().getRequest<{ user?: CurrentUser }>();
    if (!user) throw new AppException('UNAUTHENTICATED');
    if (!this.env.FEATURE_ENFORCEMENT) throw new AppException('FEATURE_DISABLED');
    return true;
  }
}
