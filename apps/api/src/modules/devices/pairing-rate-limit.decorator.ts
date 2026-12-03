import { createHash } from 'node:crypto';
import type { ExecutionContext } from '@nestjs/common';
import { Throttle, type ThrottlerOptions } from '@nestjs/throttler';
import { PAIRING_CODE_CLAIM_IP_PER_MINUTE } from '@fokuslah/shared';
import type { Request } from 'express';

const MINUTE_MS = 60_000;
const PAIRING_CLAIM_THROTTLER_NAME = 'pairing-claim-ip';

const digest = (value: string): string => createHash('sha256').update(value).digest('hex');

const ipOf = (req: Record<string, unknown>): string => {
  const expressReq = req as Partial<Request>;
  return expressReq.ip ?? expressReq.socket?.remoteAddress ?? 'unknown';
};

const keyGenerator = (
  context: ExecutionContext,
  trackerString: string,
  throttlerName: string,
): string => digest(`fokuslah:${throttlerName}:${context.getClass().name}:${trackerString}`);

/** BR-PAIR-02 / AC-DEV-07: max 10 claim attempts per minute per IP (11th returns 429). */
export const PairingClaimRateLimit = (): MethodDecorator & ClassDecorator =>
  Throttle({
    [PAIRING_CLAIM_THROTTLER_NAME]: {
      limit: PAIRING_CODE_CLAIM_IP_PER_MINUTE,
      ttl: MINUTE_MS,
      getTracker: (req: Record<string, unknown>) => ipOf(req),
      generateKey: keyGenerator,
    },
  } as Record<string, ThrottlerOptions>);

export const PAIRING_ROUTE_THROTTLERS: ThrottlerOptions[] = [
  {
    name: PAIRING_CLAIM_THROTTLER_NAME,
    ttl: MINUTE_MS,
    limit: PAIRING_CODE_CLAIM_IP_PER_MINUTE,
    skipIf: (context: ExecutionContext) => {
      const handler = context.getHandler();
      const cls = context.getClass();
      const hasLimit =
        Reflect.getMetadata(`THROTTLER:LIMIT${PAIRING_CLAIM_THROTTLER_NAME}`, handler) !==
          undefined ||
        Reflect.getMetadata(`THROTTLER:LIMIT${PAIRING_CLAIM_THROTTLER_NAME}`, cls) !== undefined;
      return !hasLimit;
    },
  },
];
