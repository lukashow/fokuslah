import { Throttle, type ThrottlerOptions } from '@nestjs/throttler';
import {
  AUTH_FORGOT_EMAIL_PER_HOUR,
  AUTH_LOGIN_IP_EMAIL_PER_MINUTE,
  AUTH_LOGIN_IP_PER_MINUTE,
  AUTH_REFRESH_PER_MINUTE,
  AUTH_REGISTER_IP_PER_HOUR,
} from '@fokuslah/shared';
import { createHash } from 'node:crypto';
import type { ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';

/**
 * Per-route auth rate limits (FR-AUTH-12). Each throttler name is distinct so
 * routes never share budgets; trackers are hashed so no raw email, IP or token
 * is ever stored in Redis.
 */
const minute = 60_000;
const hour = 60 * minute;

const digest = (value: string): string => createHash('sha256').update(value).digest('hex');

/** Throttler hands us `Record<string, unknown>`; treat it as the express request. */
type AnyRequest = Record<string, unknown> &
  Partial<Request> & { body?: { email?: unknown; refreshToken?: unknown } };

const emailOf = (req: AnyRequest): string =>
  typeof req.body?.email === 'string' ? req.body.email.toLowerCase() : '';

const ipOf = (req: AnyRequest): string => req.ip ?? 'unknown';

const throttler = (options: ThrottlerOptions) =>
  Throttle({ [options.name ?? 'unnamed']: options } as Record<string, ThrottlerOptions>);

/** Login: 5/min per IP+email AND 20/min per IP (both apply). */
export const LoginRateLimit = (): MethodDecorator & ClassDecorator =>
  Throttle({
    'login-ip-email': {
      name: 'login-ip-email',
      limit: AUTH_LOGIN_IP_EMAIL_PER_MINUTE,
      ttl: minute,
      getTracker: (req: Record<string, unknown>) =>
        digest(`${ipOf(req as AnyRequest)}:${emailOf(req as AnyRequest)}`),
      generateKey: (context: ExecutionContext, trackerString: string, throttlerName: string) =>
        digest(`fokuslah:${throttlerName}:${context.getClass().name}:${trackerString}`),
    } as ThrottlerOptions,
    'login-ip': {
      name: 'login-ip',
      limit: AUTH_LOGIN_IP_PER_MINUTE,
      ttl: minute,
      getTracker: (req: Record<string, unknown>) => ipOf(req as AnyRequest),
      generateKey: (context: ExecutionContext, trackerString: string, throttlerName: string) =>
        digest(`fokuslah:${throttlerName}:${context.getClass().name}:${trackerString}`),
    } as ThrottlerOptions,
  } as Record<string, ThrottlerOptions>);

/** Register: 5/hour per IP. */
export const RegisterRateLimit = (): MethodDecorator & ClassDecorator =>
  throttler({
    name: 'register-ip',
    limit: AUTH_REGISTER_IP_PER_HOUR,
    ttl: hour,
    getTracker: (req: Record<string, unknown>) => ipOf(req as AnyRequest),
    generateKey: (context: ExecutionContext, trackerString: string, throttlerName: string) =>
      digest(`fokuslah:${throttlerName}:${context.getClass().name}:${trackerString}`),
  });

/** Forgot password: 3/hour per email (enumeration-resistant keying). */
export const ForgotPasswordRateLimit = (): MethodDecorator & ClassDecorator =>
  throttler({
    name: 'forgot-email',
    limit: AUTH_FORGOT_EMAIL_PER_HOUR,
    ttl: hour,
    getTracker: (req: Record<string, unknown>) => digest(emailOf(req as AnyRequest)),
    generateKey: (context: ExecutionContext, trackerString: string, throttlerName: string) =>
      digest(`fokuslah:${throttlerName}:${context.getClass().name}:${trackerString}`),
  });

/** Refresh: 30/min per token (web cookie or body token). */
export const RefreshRateLimit = (): MethodDecorator & ClassDecorator =>
  throttler({
    name: 'refresh-token',
    limit: AUTH_REFRESH_PER_MINUTE,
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
    generateKey: (context: ExecutionContext, trackerString: string, throttlerName: string) =>
      digest(`fokuslah:${throttlerName}:${context.getClass().name}:${trackerString}`),
  });
