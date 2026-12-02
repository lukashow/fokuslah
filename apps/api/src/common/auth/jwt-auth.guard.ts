import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import type { AuthClientType } from '@fokuslah/shared';
import { PUBLIC_ROUTE } from './public.decorator';
import { CLIENT_TYPES, type CurrentUser } from './current-user.decorator';
import { AuthTokenService } from '../../modules/auth/auth-token.service';
import { AppException } from '../errors/app.exception';

type AuthenticatedRequest = Request & { user?: CurrentUser };

/** Verifies the bearer access token (architecture/auth.md §4). */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: AuthTokenService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(PUBLIC_ROUTE, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authorization = request.headers.authorization;
    if (!authorization?.startsWith('Bearer ')) throw new AppException('UNAUTHENTICATED');
    const user = this.tokens.verifyAccessToken(authorization.slice('Bearer '.length));
    if (!user) throw new AppException('UNAUTHENTICATED');

    // Client restrictions come from the signed claim, never the request header,
    // so a token holder cannot claim another client type (permissions.md §4).
    const allowed = this.reflector.getAllAndOverride<readonly AuthClientType[] | undefined>(
      CLIENT_TYPES,
      [context.getHandler(), context.getClass()],
    );
    if (allowed && !allowed.includes(user.clientType)) {
      throw new AppException('FORBIDDEN');
    }
    // permissions.md §4 / AC-DEV-04: a camera companion token reaches no REST route unless
    // the route lists CAMERA_COMPANION explicitly; it talks to the server over its socket.
    if (user.clientType === 'CAMERA_COMPANION' && !allowed?.includes('CAMERA_COMPANION')) {
      throw new AppException('FORBIDDEN');
    }
    request.user = user;
    return true;
  }
}
