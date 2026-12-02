'use client';
import { useEffect, useReducer } from 'react';
import { isFreshEnforcementState } from '@fokuslah/shared';

export function usePolicyFreshness(policy?: {
  version: number;
  validUntil: string;
  unlock?: { endsAt: string };
}) {
  const [, wake] = useReducer((tick: number) => tick + 1, 0);
  const expiry = policy
    ? Math.min(
        Date.parse(policy.validUntil),
        policy.unlock ? Date.parse(policy.unlock.endsAt) : Infinity,
      )
    : undefined;
  useEffect(() => {
    if (expiry === undefined) return;
    const remaining = expiry - Date.now();
    const timer =
      remaining > 0 ? window.setTimeout(wake, Math.min(remaining, 2147483647)) : undefined;
    window.addEventListener('focus', wake);
    document.addEventListener('visibilitychange', wake);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('focus', wake);
      document.removeEventListener('visibilitychange', wake);
    };
  }, [expiry]);
  const now = new Date();
  return (
    !!policy &&
    isFreshEnforcementState(policy, now) &&
    (!policy.unlock || Date.parse(policy.unlock.endsAt) > +now)
  );
}
