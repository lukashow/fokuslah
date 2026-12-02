import type { ExecutionContext } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import { describe, expect, it, vi } from 'vitest';
import type { AuthTokenService } from '../../modules/auth/auth-token.service';
import { CLIENT_TYPES, type CurrentUser } from './current-user.decorator';
import { JwtAuthGuard } from './jwt-auth.guard';
import { PUBLIC_ROUTE } from './public.decorator';

const handler = () => undefined;
class TestController {
  readonly marker = 'test';
}

function context(headers: Record<string, string>): ExecutionContext {
  const request = { headers } as Record<string, unknown>;
  return {
    getHandler: () => handler,
    getClass: () => TestController,
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

function reflector(metadata: { isPublic?: boolean; allowed?: readonly string[] }): Reflector {
  return {
    getAllAndOverride: (key: unknown) =>
      key === PUBLIC_ROUTE
        ? metadata.isPublic
        : key === CLIENT_TYPES
          ? metadata.allowed
          : undefined,
  } as unknown as Reflector;
}

const webUser: CurrentUser = {
  id: 'user-1',
  role: 'USER',
  status: 'ACTIVE',
  authSessionId: 'session-1',
  clientType: 'WEB',
};

function guardFor(allowed: readonly string[] | undefined, user: CurrentUser = webUser) {
  const tokens = { verifyAccessToken: vi.fn().mockReturnValue(user) };
  const guard = new JwtAuthGuard(reflector({ allowed }), tokens as unknown as AuthTokenService);
  return { guard, tokens };
}

describe('JwtAuthGuard', () => {
  it('reads client restrictions from the signed claim, not the request header', () => {
    const { guard, tokens } = guardFor(['ANDROID']);

    // A web token that claims to be Android in the header is still rejected.
    expect(() =>
      guard.canActivate(context({ authorization: 'Bearer web-token', 'x-client-type': 'ANDROID' })),
    ).toThrow(expect.objectContaining({ code: 'FORBIDDEN' }));
    expect(tokens.verifyAccessToken).toHaveBeenCalledWith('web-token');
  });

  it('allows a matching claim even when the header disagrees', () => {
    const { guard } = guardFor(['ANDROID'], { ...webUser, clientType: 'ANDROID' });
    const request = { headers: { authorization: 'Bearer android-token', 'x-client-type': 'WEB' } };
    const executionContext = {
      getHandler: () => handler,
      getClass: () => TestController,
      switchToHttp: () => ({ getRequest: () => request }),
    } as unknown as ExecutionContext;

    expect(guard.canActivate(executionContext)).toBe(true);
    expect(request).toMatchObject({ user: { clientType: 'ANDROID' } });
  });

  it('denies camera companion tokens on routes without an explicit allowance', () => {
    const companion: CurrentUser = { ...webUser, clientType: 'CAMERA_COMPANION' };
    expect(() =>
      guardFor(undefined, companion).guard.canActivate(context({ authorization: 'Bearer c' })),
    ).toThrow(expect.objectContaining({ code: 'FORBIDDEN' }));
    expect(
      guardFor(['CAMERA_COMPANION'], companion).guard.canActivate(
        context({ authorization: 'Bearer c' }),
      ),
    ).toBe(true);
  });

  it('requires a bearer token and a verifiable signature', () => {
    const { guard } = guardFor(undefined);
    expect(() => guard.canActivate(context({}))).toThrow(
      expect.objectContaining({ code: 'UNAUTHENTICATED' }),
    );
  });

  it('skips public routes entirely', () => {
    const tokens = { verifyAccessToken: vi.fn() };
    const guard = new JwtAuthGuard(
      reflector({ isPublic: true }),
      tokens as unknown as AuthTokenService,
    );
    expect(guard.canActivate(context({}))).toBe(true);
    expect(tokens.verifyAccessToken).not.toHaveBeenCalled();
  });
});
