import { createParamDecorator, SetMetadata, type ExecutionContext } from '@nestjs/common';
import { type AuthClientType, type UserStatus, type UserRole } from '@fokuslah/shared';

export const ALLOW_UNVERIFIED = Symbol('ALLOW_UNVERIFIED');
export const ALLOW_PENDING_DELETION = Symbol('ALLOW_PENDING_DELETION');
export const CLIENT_TYPES = Symbol('CLIENT_TYPES');

/**
 * Account status gates (permissions.md §2). Default deny; endpoints opt in.
 */
export function AllowUnverified(): MethodDecorator & ClassDecorator {
  return SetMetadata(ALLOW_UNVERIFIED, true);
}

export function AllowPendingDeletion(): MethodDecorator & ClassDecorator {
  return SetMetadata(ALLOW_PENDING_DELETION, true);
}

/** Restrict an endpoint to specific client types (companions denied by default). */
export function ClientTypes(...types: readonly AuthClientType[]): MethodDecorator {
  return SetMetadata(CLIENT_TYPES, types);
}

/** Verified access-token principal attached by JwtAuthGuard (architecture/auth.md §2.1). */
export interface CurrentUser {
  id: string;
  role: UserRole;
  status: UserStatus;
  authSessionId: string;
  clientType: AuthClientType;
}

export const CurrentUser = createParamDecorator((_data: unknown, context: ExecutionContext) => {
  const request = context.switchToHttp().getRequest<{ user?: CurrentUser }>();
  if (!request.user) throw new Error('CurrentUser requires the JwtAuthGuard');
  return request.user;
});
