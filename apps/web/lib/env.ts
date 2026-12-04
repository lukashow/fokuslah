import { z } from 'zod';

function origin(value: string | undefined, name: string): string | undefined {
  if (value === undefined) return undefined;
  const parsed = z.url({ protocol: /^https?$/, hostname: /.+/ }).safeParse(value);
  if (parsed.success) {
    const url = new URL(parsed.data);
    if (value === url.origin || value === url.origin + '/') {
      if (!url.hostname.includes('*')) return url.origin;
    }
  }
  throw new Error(`Expected an HTTP(S) origin for ${name}`);
}

// Explicit references let Next inline only the public variables into browser bundles.
export function getPublicWebEnv() {
  const realtimeOrigin = origin(process.env.NEXT_PUBLIC_REALTIME_URL, 'NEXT_PUBLIC_REALTIME_URL');
  return {
    appOrigin: origin(process.env.NEXT_PUBLIC_APP_URL, 'NEXT_PUBLIC_APP_URL'),
    realtimeOrigin:
      realtimeOrigin ??
      (process.env.NODE_ENV === 'development' ? 'http://localhost:4000' : undefined),
  };
}

/** Next development rewrite target only. Never make this the browser's API base URL. */
export function getInternalApiOrigin(): string {
  if (typeof window !== 'undefined') throw new Error('API_INTERNAL_URL is server-only');
  return origin(process.env.API_INTERNAL_URL, 'API_INTERNAL_URL') ?? 'http://localhost:4000';
}

export function isProductionBuild(): boolean {
  return process.env.NODE_ENV === 'production';
}

export function isDevelopment(): boolean {
  return process.env.NODE_ENV === 'development';
}

/** Public build-time discovery only; the browser settings API is independently guarded. */
export function isBrowserEnforcementEnabled(): boolean {
  const flag = process.env.NEXT_PUBLIC_FEATURE_BROWSER_ENFORCEMENT;
  return flag === 'true' || flag === '1';
}

export function isAndroidEnforcementEnabled(): boolean {
  const flag = z
    .enum(['true', 'false', '1', '0'])
    .optional()
    .parse(process.env.NEXT_PUBLIC_FEATURE_ENFORCEMENT);
  return flag === 'true' || flag === '1';
}

/** CR-0023: build-time client flag. Off (default) = direct browser-only screen setup;
 * on = the original extension-bound two-path setup. Server never gates on it. */
export function isScreenBindingEnabled(): boolean {
  const flag = process.env.NEXT_PUBLIC_FEATURE_SCREEN_BINDING;
  return flag === 'true' || flag === '1';
}
