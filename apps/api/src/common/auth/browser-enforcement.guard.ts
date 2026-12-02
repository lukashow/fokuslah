import { Inject, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { API_ENV, type ApiEnv } from '../../config/env';
import { AppException } from '../errors/app.exception';
import type { CurrentUser } from './current-user.decorator';

/** Browser enforcement and registration surfaces only. No client header can turn an Android token into a web client. */
@Injectable()
export class BrowserEnforcementGuard implements CanActivate {
  constructor(@Inject(API_ENV) private readonly env: ApiEnv) {}
  canActivate(ctx: ExecutionContext): boolean {
    const { user } = ctx.switchToHttp().getRequest<{ user?: CurrentUser }>();
    if (!user) throw new AppException('UNAUTHENTICATED');
    if (!this.env.FEATURE_BROWSER_ENFORCEMENT || user.clientType === 'ANDROID')
      throw new AppException('FEATURE_DISABLED');
    if (user.clientType !== 'EXTENSION' && user.clientType !== 'WEB')
      throw new AppException('FORBIDDEN');
    return true;
  }
}
