import type { UserRole } from '@fokuslah/shared';
import {
  applyDecorators,
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
  SetMetadata,
  UseGuards,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AppException } from '../errors/app.exception';
import type { CurrentUser } from './current-user.decorator';

const REQUIRED_ROLES = Symbol('REQUIRED_ROLES');

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(@Inject(Reflector) private readonly reflector: Reflector) {}
  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<readonly UserRole[]>(REQUIRED_ROLES, [
      context.getHandler(),
      context.getClass(),
    ]);
    // Authentication and account-status guards run globally before role-scoped guards.
    const { user } = context.switchToHttp().getRequest<{ user?: CurrentUser }>();
    // A bound camera token is never a platform administrator principal (permissions §3).
    if (!user || user.clientType === 'CAMERA_COMPANION' || !roles?.includes(user.role)) {
      throw new AppException('FORBIDDEN');
    }
    return true;
  }
}
export function Roles(...roles: UserRole[]): ClassDecorator & MethodDecorator {
  return applyDecorators(SetMetadata(REQUIRED_ROLES, roles), UseGuards(RolesGuard));
}
