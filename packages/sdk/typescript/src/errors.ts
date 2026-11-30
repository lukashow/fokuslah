import { ErrorResponseSchema } from '@fokuslah/schemas';
import type { components } from './generated/schema';

/** The server error envelope (not an HTTP Response or a thrown fetch error). */
export type ApiError = components['schemas']['ErrorResponse'];

export function isApiError(value: unknown): value is ApiError {
  return ErrorResponseSchema.safeParse(value).success;
}

export function hasErrorCode(value: unknown, code: ApiError['error']['code']): boolean {
  return isApiError(value) && value.error.code === code;
}
