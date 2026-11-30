import { ERROR_CODES, type ErrorCode } from '@fokuslah/shared';

/** Details are returned to the caller. Include only explicitly documented, public fields. */
export class AppException extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly details?: unknown,
  ) {
    super(ERROR_CODES[code].defaultMessage);
    this.name = 'AppException';
  }
}
