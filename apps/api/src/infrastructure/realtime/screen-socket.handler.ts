import type { ModuleRef } from '@nestjs/core';
import type { Socket } from 'socket.io';
import { BrowserOnlyLeaseRequestSchema, ScreenReleaseSchema } from '@fokuslah/schemas';
import { ScreenPairing, type Party } from '../../modules/screen-monitoring/screen-pairing';
import type { AckPrincipal } from './enforcement-ack.handler';

/** No raw payload logging, room broadcasts or buffered browsing events. Identity
 * comes only from the verified handshake. CR-0024: only the browser-only lease
 * events remain (`screen:fallback-lease`, `screen:release`); the extension-bound
 * protocol (`screen:pair`/`sample`/`share`/`refresh`, `extension:*`) is removed. */
export function bindScreenSocket(
  socket: Socket,
  user: AckPrincipal,
  modules: ModuleRef | undefined,
) {
  if (!modules || user.clientType !== 'WEB') return;
  let pair: ScreenPairing;
  try {
    pair = modules.get(ScreenPairing, { strict: false });
  } catch {
    return;
  }
  if (!pair) return;
  const p: Party = { ...user, socket: socket.id };
  let chain = Promise.resolve(),
    queued = 0;
  // Preserve wire order across async Redis/DB operations without unbounded
  // buffering. A stalled or flooding source cannot keep an optimistic gate.
  const ordered = (work: () => Promise<void>) => {
    if (queued >= 32) {
      socket.disconnect(true);
      return;
    }
    queued++;
    chain = chain
      .then(work)
      .catch(() => undefined)
      .finally(() => {
        queued--;
      });
  };
  const run = (work: () => Promise<void>) => {
    void work().catch(() => undefined);
  };
  let disconnected = false,
    controlAt = -Infinity;
  const control = () => {
    const now = performance.now();
    if (now - controlAt < 125) return false;
    controlAt = now;
    return true;
  };
  socket.on('screen:fallback-lease', (raw: unknown, reply: unknown) =>
    ordered(async () => {
      if (typeof reply !== 'function') return;
      const v = BrowserOnlyLeaseRequestSchema.safeParse(raw);
      try {
        reply(
          v.success && !disconnected && control()
            ? await pair.issueBrowserOnly(p, v.data.sessionId)
            : null,
        );
      } catch {
        reply(null);
      }
    }),
  );
  socket.on('screen:release', (raw: unknown) =>
    run(async () => {
      const v = ScreenReleaseSchema.safeParse(raw);
      if (!v.success) return;
      await pair.store.change(p.id, (s) => {
        s.browserOnly = s.browserOnly?.filter(
          (x) => !(x.id === v.data.bindingId && x.host === p.socket && x.auth === p.authSessionId),
        );
        return true;
      });
    }),
  );
  socket.on('disconnect', () => {
    disconnected = true;
    // RAM-only control state: the lease dies with its host socket.
    void pair.store
      .change(p.id, (s) => {
        s.browserOnly = s.browserOnly?.filter((x) => x.host !== p.socket);
        return true;
      })
      .catch(() => undefined);
  });
}
