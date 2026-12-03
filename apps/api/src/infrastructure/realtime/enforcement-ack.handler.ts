import type { ModuleRef } from '@nestjs/core';
import { EnforcementAckSchema } from '@fokuslah/schemas';
import {
  ENFORCEMENT_ACK_MAX_PER_SECOND,
  REALTIME_RATE_AUTHENTICATED_MULTIPLIER,
} from '@fokuslah/shared';
import type { Socket } from 'socket.io';
import type { z } from 'zod';
import type { CurrentUser } from '../../common/auth/current-user.decorator';

export const ENFORCEMENT_ACK_HANDLER = Symbol('ENFORCEMENT_ACK_HANDLER');
export type AckPrincipal = Pick<CurrentUser, 'id' | 'authSessionId' | 'clientType'>;
export interface EnforcementAckHandler {
  acknowledge(user: AckPrincipal, ack: z.infer<typeof EnforcementAckSchema>): Promise<void>;
}

/** Untrusted inbound attempts (even malformed ones) share one bounded window per socket.
 * CR-0021: authenticated sockets get a doubled budget. */
export function bindEnforcementAck(
  socket: Socket,
  user: AckPrincipal,
  modules: ModuleRef | undefined,
  env: { FEATURE_BROWSER_ENFORCEMENT: boolean; FEATURE_ENFORCEMENT?: boolean },
  monotonic = () => performance.now(),
) {
  const allowed =
    (user.clientType === 'EXTENSION' && env.FEATURE_BROWSER_ENFORCEMENT) ||
    (user.clientType === 'ANDROID' && Boolean(env.FEATURE_ENFORCEMENT));
  if (!modules || !allowed) return;
  const maxPerSecond = ENFORCEMENT_ACK_MAX_PER_SECOND * REALTIME_RATE_AUTHENTICATED_MULTIPLIER;
  const recent: number[] = [];
  socket.on('enforcement:ack', async (raw: unknown) => {
    const now = monotonic();
    while (recent.length && recent[0] <= now - 1000) recent.shift();
    if (recent.length >= maxPerSecond) return;
    recent.push(now);
    const parsed = EnforcementAckSchema.safeParse(raw);
    if (!parsed.success) return;
    try {
      const handler = modules.get<EnforcementAckHandler>(ENFORCEMENT_ACK_HANDLER, {
        strict: false,
      });
      await handler.acknowledge(user, parsed.data);
    } catch {
      // A revoked installation, unavailable backend or invalid claim must not broadcast a status.
    }
  });
}
