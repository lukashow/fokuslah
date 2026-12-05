import {
  Inject,
  Injectable,
  SetMetadata,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AppException } from '../../common/errors/app.exception';
import { API_ENV, type ApiEnv } from '../../config/env';

const FIREBASE_AUTH_ROUTE = Symbol('firebase-auth-route');

export const FirebaseAuthRoute = () => SetMetadata(FIREBASE_AUTH_ROUTE, true);

@Injectable()
export class FirebaseAuthFeatureGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(API_ENV) private readonly env: ApiEnv,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    if (
      !this.env.FEATURE_FIREBASE_AUTH &&
      this.reflector.get(FIREBASE_AUTH_ROUTE, context.getHandler())
    ) {
      throw new AppException('FEATURE_DISABLED');
    }
    return true;
  }
}
