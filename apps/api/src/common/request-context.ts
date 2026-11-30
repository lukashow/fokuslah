import { randomBytes } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { NextFunction, Request, Response } from 'express';
import { AUTH_CLIENT_TYPES } from '@fokuslah/shared';

const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
function encode(value: bigint, length: number): string {
  let result = '';
  for (let i = 0; i < length; i++) {
    result = alphabet[Number(value & 31n)] + result;
    value >>= 5n;
  }
  return result;
}

/** A ULID: 48 bits of wall time and 80 bits of cryptographic randomness. */
export function requestId(header: unknown): string {
  if (typeof header === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(header)) return header;
  return (
    encode(BigInt(new Date().getTime()), 10) +
    encode(BigInt('0x' + randomBytes(10).toString('hex')), 16)
  );
}

export function setRequestId(req: Request, res: Response, next: NextFunction): void {
  req.id = requestId(req.headers['x-request-id']);
  res.setHeader('X-Request-Id', req.id);
  next();
}

type SafeMetadata = IncomingMessage & { user?: { id: string }; route?: { path?: unknown } };

export function requestMetadata(req: SafeMetadata) {
  const header = req.headers['x-client-type'];
  const clientType = AUTH_CLIENT_TYPES.find((type) => type === header) ?? 'WEB';
  // Only framework route patterns are trusted. Never fall back to req.url/originalUrl.
  return {
    requestId: req.id,
    method: req.method,
    route: typeof req.route?.path === 'string' ? req.route.path : undefined,
    clientType,
    userId: req.user?.id,
  };
}
