import { Throttle, type ThrottlerOptions } from '@nestjs/throttler';
import {
  AUTH_FORGOT_EMAIL_PER_HOUR,
  AUTH_LOGIN_IP_EMAIL_PER_MINUTE,
  AUTH_LOGIN_IP_PER_MINUTE,
  AUTH_RATE_AUTHENTICATED_MULTIPLIER,
  AUTH_REFRESH_PER_MINUTE,
  AUTH_REGISTER_IP_PER_HOUR,
} from '@fokuslah/shared';
import { createHash } from 'node:crypto';
import type { ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';

/**
 * Per-route auth rate limits (FR-AUTH-12). Every name below is also declared in
 * `HttpModule`'s throttlers array — the guard only evaluates names configured
 * there, reading this decorator's route metadata (limit, ttl, tracker, key
 * generator) for it. The module-level `skipIf` opts a route in only when the
 * decorator actually set the metadata, so undecorated routes keep just the
 * global budget. Trackers and keys are SHA-256 digests: no raw email, IP or
 * token is ever stored in Redis.
 */
const minute = 60_000;
const hour = 60 * minute;

const digest = (value: string): string => createHash('sha256').update(value).digest('hex');

/** Throttler hands us `Record<string, unknown>`; treat it as the express request. */
type AnyRequest = Record<string, unknown> &
  Partial<Request> & { body?: { email?: unknown; refreshToken?: unknown; intent?: unknown } };

const emailOf = (req: AnyRequest): string =>
  typeof req.body?.email === 'string' ? req.body.email.toLowerCase() : '';

const ipOf = (req: AnyRequest): string => req.ip ?? 'unknown';

const keyGenerator = (
  context: ExecutionContext,
  trackerString: string,
  throttlerName: string,
): string => digest(`fokuslah:${throttlerName}:${context.getClass().name}:${trackerString}`);

/** Login: 5/min per IP+email AND 20/min per IP (both apply). */
export const LoginRateLimit = (): MethodDecorator & ClassDecorator =>
  Throttle({
    'login-ip-email': {
      limit: AUTH_LOGIN_IP_EMAIL_PER_MINUTE,
      ttl: minute,
      getTracker: (req: Record<string, unknown>) =>
        digest(`${ipOf(req as AnyRequest)}:${emailOf(req as AnyRequest)}`),
      generateKey: keyGenerator,
    },
    'login-ip': {
      limit: AUTH_LOGIN_IP_PER_MINUTE,
      ttl: minute,
      getTracker: (req: Record<string, unknown>) => ipOf(req as AnyRequest),
      generateKey: keyGenerator,
    },
  } as Record<string, ThrottlerOptions>);

/** Register: 5/hour per IP. */
export const RegisterRateLimit = (): MethodDecorator & ClassDecorator =>
  Throttle({
    'register-ip': {
      limit: AUTH_REGISTER_IP_PER_HOUR,
      ttl: hour,
      getTracker: (req: Record<string, unknown>) => ipOf(req as AnyRequest),
      generateKey: keyGenerator,
    },
  } as Record<string, ThrottlerOptions>);

/** Firebase uses its own IP budget; explicit signup also gets the registration cap. */
export const FirebaseExchangeRateLimit = (): MethodDecorator & ClassDecorator =>
  Throttle({
    'firebase-ip': {
      limit: AUTH_LOGIN_IP_PER_MINUTE,
      ttl: minute,
      getTracker: (req: Record<string, unknown>) => ipOf(req as AnyRequest),
      generateKey: keyGenerator,
    },
    'firebase-signup-ip': {
      limit: AUTH_REGISTER_IP_PER_HOUR,
      ttl: hour,
      getTracker: (req: Record<string, unknown>) => ipOf(req as AnyRequest),
      generateKey: keyGenerator,
    },
  } as Record<string, ThrottlerOptions>);

/** Linking gets its own IP cap before any password recheck or provider query. */
export const FirebaseLinkingRateLimit = (): MethodDecorator & ClassDecorator =>
  Throttle({
    'firebase-link-ip': {
      limit: AUTH_LOGIN_IP_PER_MINUTE,
      ttl: minute,
      getTracker: (req: Record<string, unknown>) => ipOf(req as AnyRequest),
      generateKey: keyGenerator,
    },
  } as Record<string, ThrottlerOptions>);

/** Handoff exchange: 20/min per IP (same anonymous IP budget as login). */
export const HandoffExchangeRateLimit = (): MethodDecorator & ClassDecorator =>
  Throttle({
    'handoff-exchange-ip': {
      limit: AUTH_LOGIN_IP_PER_MINUTE,
      ttl: minute,
      getTracker: (req: Record<string, unknown>) => ipOf(req as AnyRequest),
      generateKey: keyGenerator,
    },
  } as Record<string, ThrottlerOptions>);

/** Forgot password: 3/hour per email (enumeration-resistant keying). */
export const ForgotPasswordRateLimit = (): MethodDecorator & ClassDecorator =>
  Throttle({
    'forgot-email': {
      limit: AUTH_FORGOT_EMAIL_PER_HOUR,
      ttl: hour,
      getTracker: (req: Record<string, unknown>) => digest(emailOf(req as AnyRequest)),
      generateKey: keyGenerator,
    },
  } as Record<string, ThrottlerOptions>);

/** Refresh: 30/min per token (web cookie or body token); 60/min while the presented
 * token maps to a live auth session (CR-0021: a valid session is a logged-in user). */
export const RefreshRateLimit = (): MethodDecorator & ClassDecorator =>
  Throttle({
    'refresh-token': {
      limit: (context: ExecutionContext): Promise<number> => refreshLimitFor(context),
      ttl: minute,
      getTracker: (req: Record<string, unknown>) => {
        const cookies = (req as { cookies?: Record<string, unknown> }).cookies;
        const cookie = cookies?.fk_rt;
        const body = (req as { body?: { refreshToken?: unknown } }).body;
        const token =
          typeof body?.refreshToken === 'string'
            ? body.refreshToken
            : typeof cookie === 'string'
              ? cookie
              : '';
        return digest(token);
      },
      generateKey: keyGenerator,
    },
  } as Record<string, ThrottlerOptions>);

/** The @Throttle decorator sets `THROTTLER:LIMIT<name>` on the handler/class. */
const skipUndecorated =
  (name: string) =>
  (context: ExecutionContext): boolean => {
    const metadataKey = `THROTTLER:LIMIT${name}`;
    return (
      Reflect.getMetadata(metadataKey, context.getHandler()) === undefined &&
      Reflect.getMetadata(metadataKey, context.getClass()) === undefined
    );
  };

/**
 * Plugged in by the auth module at bootstrap (the decorator runs at import time,
 * before DI exists). Returns the doubled refresh budget while the presented
 * token belongs to a live, unrevoked, unexpired auth session (CR-0021).
 */
let refreshSessionProbe: ((token: string) => Promise<boolean>) | undefined;

export function setRefreshSessionProbe(probe: (token: string) => Promise<boolean>): void {
  refreshSessionProbe = probe;
}

const rawRefreshToken = (req: Record<string, unknown>): string => {
  const cookies = (req as { cookies?: Record<string, unknown> }).cookies;
  const cookie = cookies?.fk_rt;
  const body = (req as { body?: { refreshToken?: unknown } }).body;
  return typeof body?.refreshToken === 'string'
    ? body.refreshToken
    : typeof cookie === 'string'
      ? cookie
      : '';
};

async function refreshLimitFor(_context: ExecutionContext): Promise<number> {
  const req = _context.switchToHttp().getRequest<Record<string, unknown>>();
  const token = rawRefreshToken(req);
  if (!token || !refreshSessionProbe) return AUTH_REFRESH_PER_MINUTE;
  try {
    return (await refreshSessionProbe(token))
      ? AUTH_REFRESH_PER_MINUTE * AUTH_RATE_AUTHENTICATED_MULTIPLIER
      : AUTH_REFRESH_PER_MINUTE;
  } catch {
    return AUTH_REFRESH_PER_MINUTE; // fail closed to the anonymous budget
  }
}

/**
 * The named auth throttlers declared in `HttpModule`. The fallback limit/ttl
 * only ever applies to routes carrying the matching decorator; `getTracker` /
 * `generateKey` come from the route metadata on decorated routes.
 */
export const AUTH_ROUTE_THROTTLERS: ThrottlerOptions[] = [
  {
    name: 'login-ip-email',
    ttl: minute,
    limit: AUTH_LOGIN_IP_EMAIL_PER_MINUTE,
    skipIf: skipUndecorated('login-ip-email'),
  },
  {
    name: 'login-ip',
    ttl: minute,
    limit: AUTH_LOGIN_IP_PER_MINUTE,
    skipIf: skipUndecorated('login-ip'),
  },
  {
    name: 'register-ip',
    ttl: hour,
    limit: AUTH_REGISTER_IP_PER_HOUR,
    skipIf: skipUndecorated('register-ip'),
  },
  {
    name: 'firebase-ip',
    ttl: minute,
    limit: AUTH_LOGIN_IP_PER_MINUTE,
    skipIf: skipUndecorated('firebase-ip'),
  },
  {
    name: 'firebase-link-ip',
    ttl: minute,
    limit: AUTH_LOGIN_IP_PER_MINUTE,
    skipIf: skipUndecorated('firebase-link-ip'),
  },
  {
    name: 'firebase-signup-ip',
    ttl: hour,
    limit: AUTH_REGISTER_IP_PER_HOUR,
    skipIf: (context) =>
      skipUndecorated('firebase-signup-ip')(context) ||
      context.switchToHttp().getRequest<AnyRequest>().body?.intent !== 'SIGNUP',
  },
  {
    name: 'handoff-exchange-ip',
    ttl: minute,
    limit: AUTH_LOGIN_IP_PER_MINUTE,
    skipIf: skipUndecorated('handoff-exchange-ip'),
  },
  {
    name: 'forgot-email',
    ttl: hour,
    limit: AUTH_FORGOT_EMAIL_PER_HOUR,
    skipIf: skipUndecorated('forgot-email'),
  },
  {
    name: 'refresh-token',
    ttl: minute,
    limit: AUTH_REFRESH_PER_MINUTE,
    skipIf: skipUndecorated('refresh-token'),
  },
];
