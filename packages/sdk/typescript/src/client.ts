import createClient from 'openapi-fetch';
import type { paths } from './generated/schema';
import { authMiddleware, type SessionCallbacks } from './middleware';

// Nest documents the full path. SDK operations are relative to the versioned base URL.
type ApiPaths = {
  [K in keyof paths as K extends `/api/v1${infer Operation}` ? Operation : never]: paths[K];
};

export interface ApiClientOptions extends SessionCallbacks {
  /** The trusted Fokuslah API base: /api/v1 in the web app, absolute for extension/SSR. */
  baseUrl: string;
  headers?: HeadersInit;
  fetch?: (request: Request) => Promise<Response>;
}

export function createApiClient(options: ApiClientOptions) {
  const relative = options.baseUrl.startsWith('/') && !options.baseUrl.startsWith('//');
  if (relative && /[\\?#]/.test(options.baseUrl)) throw new TypeError('Invalid relative API base.');
  // A Next client module may be evaluated during SSR. Constructing its client needs
  // no browser globals; actually fetching server-side requires an explicit absolute URL.
  const base = relative
    ? globalThis.location && new URL(options.baseUrl, globalThis.location.origin)
    : new URL(options.baseUrl);
  if (
    base &&
    (!['https:', 'http:'].includes(base.protocol) ||
      base.username ||
      base.password ||
      base.search ||
      base.hash)
  ) {
    throw new TypeError('Expected an HTTP(S) API base without credentials, query or fragment.');
  }
  const client = createClient<ApiPaths>({
    baseUrl: (base?.href ?? options.baseUrl).replace(/\/$/, ''),
    headers: options.headers,
    fetch: options.fetch,
    redirect: 'error',
  });
  client.use(authMiddleware(base, options));
  return client;
}
