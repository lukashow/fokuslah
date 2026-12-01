import { AuthClientTypeHeaderSchema } from '@fokuslah/schemas';
import type { AuthClientType } from '@fokuslah/shared';
import { AppException } from '../errors/app.exception';

/**
 * FR-AUTH-08: the header selects cookie vs body delivery and is part of the
 * contract, so an unknown value is a validation error — never a silent cast.
 * An absent header means a web client.
 */
export function parseClientType(header: string | string[] | undefined): AuthClientType {
  if (header === undefined) return 'WEB';
  const parsed = AuthClientTypeHeaderSchema.safeParse(header);
  if (!parsed.success) throw new AppException('VALIDATION_FAILED');
  return parsed.data;
}
