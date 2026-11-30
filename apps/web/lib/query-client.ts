import { QueryClient } from '@tanstack/react-query';
import { ERROR_CODES } from '@fokuslah/shared';
import { isApiError } from '@fokuslah/sdk';

/** A query hook may throw a catalog error (SDK) or an HTTP Response. Do not retry either kind of 4xx. */
export function shouldRetryQuery(failures: number, error: unknown): boolean {
  const status = isApiError(error)
    ? ERROR_CODES[error.error.code].status
    : error instanceof Response
      ? error.status
      : undefined;
  return failures < 1 && (status === undefined || status < 400 || status >= 500);
}

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { staleTime: 30_000, retry: shouldRetryQuery, refetchOnWindowFocus: true },
    },
  });
}
