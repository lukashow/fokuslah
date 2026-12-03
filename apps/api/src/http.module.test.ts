import { describe, expect, it } from 'vitest';
import { AUTH_RATE_AUTHENTICATED_MULTIPLIER } from '@fokuslah/shared';
import { clientBudget, skipAuthenticatedReads } from './http.module';

/** CR-0021 budget helpers: the guard resolves these per request. */
const context = (method: string, user?: { id: string }) =>
  ({
    switchToHttp: () => ({ getRequest: () => ({ method, user }) }),
  }) as never;

describe('CR-0021 throttler budgets', () => {
  it('anonymous requests keep the 60/min budget regardless of verb', () => {
    for (const method of ['GET', 'POST', 'PATCH', 'PUT', 'DELETE']) {
      expect(clientBudget(context(method))).toBe(60);
      expect(skipAuthenticatedReads(context(method))).toBe(false);
    }
  });

  it('authenticated write requests get the doubled budget', () => {
    const user = { id: 'user-1' };
    for (const method of ['POST', 'PATCH', 'PUT', 'DELETE']) {
      expect(clientBudget(context(method, user))).toBe(120 * AUTH_RATE_AUTHENTICATED_MULTIPLIER);
      expect(skipAuthenticatedReads(context(method, user))).toBe(false);
    }
  });

  it('authenticated read-only requests are skipped entirely', () => {
    const user = { id: 'user-1' };
    for (const method of ['GET', 'HEAD', 'OPTIONS']) {
      // The limit value is irrelevant when skipIf returns true; the helper
      // contract is what matters here.
      expect(skipAuthenticatedReads(context(method, user))).toBe(true);
    }
    // Method matching is case-insensitive.
    expect(skipAuthenticatedReads(context('get', user))).toBe(true);
  });
});
