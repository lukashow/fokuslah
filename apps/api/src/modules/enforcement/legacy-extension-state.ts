import {
  Injectable,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import type { EnforcementState } from '@fokuslah/schemas';
import type { Request } from 'express';
import { map, type Observable } from 'rxjs';

export const ENFORCEMENT_SCHEMA_HEADER = 'x-fokuslah-enforcement-schema';
export const CURRENT_ENFORCEMENT_SCHEMA_VERSION = '2';

export type LegacyExtensionEnforcementState = Omit<EnforcementState, 'android'> & {
  android: {
    active: boolean;
    allowedPackages: string[];
    suppressNotifications: boolean;
  };
};

/**
 * Projects canonical EnforcementState to the pre-blocklist `android` shape expected by
 * already-published Chrome Web Store / Firefox Add-ons extensions (which parse the full
 * payload with strict Zod validation even though they only consume `web` / lock fields).
 */
export function toLegacyExtensionEnforcementState(
  state: EnforcementState,
): LegacyExtensionEnforcementState {
  return {
    ...state,
    android: {
      active: state.android.active,
      allowedPackages: [],
      suppressNotifications: state.android.suppressNotifications,
    },
  };
}

function isCanonicalEnforcementState(value: unknown): value is EnforcementState {
  if (!value || typeof value !== 'object') return false;
  const obj = value as Record<string, unknown>;
  if (typeof obj.version !== 'number') return false;
  if (!obj.web || typeof obj.web !== 'object') return false;
  if (!obj.android || typeof obj.android !== 'object') return false;
  const android = obj.android as Record<string, unknown>;
  return Array.isArray(android.blockedPackages) && typeof android.active === 'boolean';
}

function readSchemaHeader(req: Request): string | undefined {
  const raw = req.headers[ENFORCEMENT_SCHEMA_HEADER];
  if (Array.isArray(raw)) return raw[0];
  return typeof raw === 'string' ? raw : undefined;
}

type AuthenticatedRequest = Request & { user?: { clientType?: string } };

/**
 * Registered BEFORE ZodSerializerInterceptor in BoundaryModule so ZodSerializerInterceptor
 * validates the canonical EnforcementState first, and this interceptor rewrites only the
 * outbound `android` block for legacy EXTENSION clients that do not advertise schema v2.
 */
@Injectable()
export class LegacyExtensionStateInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (
      req.user?.clientType !== 'EXTENSION' ||
      readSchemaHeader(req) === CURRENT_ENFORCEMENT_SCHEMA_VERSION
    ) {
      return next.handle();
    }
    return next.handle().pipe(
      map((body) =>
        isCanonicalEnforcementState(body) ? toLegacyExtensionEnforcementState(body) : body,
      ),
    );
  }
}
