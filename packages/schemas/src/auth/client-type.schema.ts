import { AUTH_CLIENT_TYPES } from '@fokuslah/shared';
import { z } from 'zod';

/** `X-Client-Type` request header (FR-AUTH-08); an absent header means `WEB`. */
export const AuthClientTypeHeaderSchema = z.enum(AUTH_CLIENT_TYPES);

export type AuthClientTypeHeader = z.infer<typeof AuthClientTypeHeaderSchema>;
