import type { ExecutionContext } from '@nestjs/common';
import type { EnforcementState } from '@fokuslah/schemas';
import { firstValueFrom, of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import {
  CURRENT_ENFORCEMENT_SCHEMA_VERSION,
  ENFORCEMENT_SCHEMA_HEADER,
  LegacyExtensionStateInterceptor,
  toLegacyExtensionEnforcementState,
} from '../legacy-extension-state';

const canonicalState: EnforcementState = {
  version: 42,
  computedAt: '2026-12-07T09:00:00.000Z',
  validUntil: '2026-12-07T09:30:00.000Z',
  focusLock: {
    active: true,
    sessionId: '5145ac7d-bcc9-4d85-bfd5-f83fe1d08a86',
    endsAtEstimate: '2026-12-07T09:25:00.000Z',
  },
  dailyLock: {
    active: false,
    progressMinutes: 10,
    targetMinutes: 60,
  },
  web: {
    mode: 'BLOCKLIST',
    blockedDomains: ['youtube.com'],
    allowedDomains: [],
  },
  android: {
    active: true,
    blockedPackages: ['com.instagram.android'],
    suppressNotifications: true,
    notificationSuppressionMode: 'BLOCKED_APPS',
  },
};

function makeHttpContext(clientType?: string, headers: Record<string, string> = {}): ExecutionContext {
  return {
    getType: () => 'http',
    switchToHttp: () => ({
      getRequest: () => ({
        user: clientType ? { clientType } : undefined,
        headers,
      }),
    }),
  } as unknown as ExecutionContext;
}

describe('LegacyExtensionStateInterceptor (store extension compatibility)', () => {
  const interceptor = new LegacyExtensionStateInterceptor();

  it('rewrites android to pre-blocklist shape for legacy EXTENSION callers without schema v2 header', async () => {
    const ctx = makeHttpContext('EXTENSION');
    const result = await firstValueFrom(
      interceptor.intercept(ctx, { handle: () => of(canonicalState) }),
    );
    expect(result).toEqual(toLegacyExtensionEnforcementState(canonicalState));
    expect(result).toEqual({
      ...canonicalState,
      android: {
        active: true,
        allowedPackages: [],
        suppressNotifications: true,
      },
    });
  });

  it('keeps canonical EnforcementState for schema v2 EXTENSION, WEB, and ANDROID callers', async () => {
    for (const ctx of [
      makeHttpContext('EXTENSION', {
        [ENFORCEMENT_SCHEMA_HEADER]: CURRENT_ENFORCEMENT_SCHEMA_VERSION,
      }),
      makeHttpContext('WEB'),
      makeHttpContext('ANDROID'),
    ]) {
      const result = await firstValueFrom(
        interceptor.intercept(ctx, { handle: () => of(canonicalState) }),
      );
      expect(result).toBe(canonicalState);
    }
  });

  it('leaves non-EnforcementState responses untouched for legacy EXTENSION callers', async () => {
    const other = { ok: true, accepted: 3 };
    const next = { handle: vi.fn(() => of(other)) };
    const result = await firstValueFrom(interceptor.intercept(makeHttpContext('EXTENSION'), next));
    expect(result).toBe(other);
  });
});
