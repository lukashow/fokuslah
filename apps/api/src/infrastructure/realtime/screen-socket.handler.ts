import { randomUUID } from 'node:crypto';
import { observedBindingsAtLoss } from '../../modules/screen-monitoring/screen-loss-observer';
import type { ModuleRef } from '@nestjs/core';
import type { Socket } from 'socket.io';
import {
  BrowserOnlyLeaseRequestSchema,
  ExtensionActiveTabSchema,
  ExtensionPairSchema,
  ExtensionPresenceSchema,
  ExtensionPrivacySchema,
  ScreenPairSchema,
  ScreenReleaseSchema,
  ScreenShareSchema,
  ScreenSampleSchema,
} from '@fokuslah/schemas';
import {
  installationRoom,
  ScreenPairing,
  type Party,
} from '../../modules/screen-monitoring/screen-pairing';
import { REALTIME_RATE_AUTHENTICATED_MULTIPLIER } from '@fokuslah/shared';
import type { AckPrincipal } from './enforcement-ack.handler';

/** No raw payload logging, room broadcasts or buffered browsing events. Identity
 * comes only from the verified handshake + the durable device registration. */
export function bindScreenSocket(
  socket: Socket,
  user: AckPrincipal,
  modules: ModuleRef | undefined,
) {
  if (!modules || !['WEB', 'EXTENSION'].includes(user.clientType)) return;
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
  let device: string | undefined,
    disconnected = false,
    controlAt = -Infinity;
  const recent: number[] = [];
  const control = () => {
    const now = performance.now();
    if (now - controlAt < 125) return false;
    controlAt = now;
    return true;
  };
  const run = (work: () => Promise<void>) => {
    void work().catch(() => undefined);
  };
  async function register(id: string) {
    if (device && device !== id) return false;
    if (!(await pair.devices.findBoundBrowser(p, id, pair.time.now())) || disconnected)
      return false;
    device = id;
    await socket.join(installationRoom(p.id, id));
    return !disconnected;
  }
  if (p.clientType === 'EXTENSION') {
    socket.on('extension:presence', (raw: unknown) =>
      run(async () => {
        const v = ExtensionPresenceSchema.safeParse(raw);
        if (v.success && control()) await register(v.data.deviceId);
      }),
    );
    socket.on('extension:pair', (raw: unknown) =>
      run(async () => {
        const v = ExtensionPairSchema.safeParse(raw);
        if (v.success && (await register(v.data.deviceId)))
          await pair.claim(p, v.data.challenge, v.data.deviceId);
      }),
    );
    socket.on('extension:privacy', (raw: unknown) =>
      ordered(async () => {
        const v = ExtensionPrivacySchema.safeParse(raw);
        if (v.success && device && !disconnected) await pair.privacy(p, v.data);
      }),
    );
    socket.on('extension:active-tab', (raw: unknown) =>
      ordered(async () => {
        const now = performance.now();
        while (recent.length && recent[0] <= now - 1000) recent.shift();
        // realtime.md §3 (CR-0021): doubled budget for the authenticated socket.
        if (recent.length >= 2 * REALTIME_RATE_AUTHENTICATED_MULTIPLIER) return;
        recent.push(now);
        const event = ExtensionActiveTabSchema.safeParse(raw);
        if (!event.success || !device || disconnected) return;
        const row = (await pair.store.read(p.id)).bindings.find(
          (b) =>
            b.source === socket.id &&
            b.device === device &&
            b.extensionAuth === p.authSessionId &&
            b.live &&
            b.readiness === 'READY' &&
            b.privacy === 'ELIGIBLE' &&
            b.sessionId,
        );
        if (!row || event.data.sessionId !== row.sessionId) return;
        if (!(await pair.devices.findBoundBrowser(p, device, pair.time.now()))) return;
        const scope = await pair.access.observe(p.id, row.host);
        if (!scope || scope.sessionId !== row.sessionId) return;
        const still = (await pair.store.read(p.id)).bindings.some(
          (b) => b.id === row.id && b.revision === row.revision && b.source === p.socket,
        );
        if (still && !disconnected)
          pair.io.toScreenSocket(row.host, 'extension:active-tab', {
            domain: event.data.domain,
            at: event.data.at,
            sessionId: scope.sessionId,
          });
      }),
    );
  } else {
    let sampling = false;
    socket.on('screen:sample', async (raw: unknown, reply: unknown) => {
      if (typeof reply !== 'function') return;
      const v = ScreenSampleSchema.safeParse(raw);
      if (!v.success || sampling || disconnected) {
        reply(false);
        return;
      }
      sampling = true;
      try {
        const row = (await pair.store.read(p.id)).bindings.find(
          (x) =>
            x.id === v.data.bindingId &&
            x.generation === v.data.generation &&
            x.sessionId === v.data.sessionId &&
            x.webAuth === p.authSessionId &&
            x.host === p.socket,
        );
        reply(Boolean(row && (await pair.sample(p.id, row, v.data.tabAt)) && !disconnected));
      } catch {
        reply(false);
      } finally {
        sampling = false;
      }
    });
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
    socket.on('screen:pair', async (raw: unknown, reply: unknown) => {
      let accepted = false;
      try {
        const v = ScreenPairSchema.safeParse(raw);
        accepted = v.success && control() && (await pair.begin(p, v.data.challenge));
      } catch {
        accepted = false;
      } finally {
        if (typeof reply === 'function') reply(accepted && !disconnected);
      }
    });
    socket.on('screen:share', (raw: unknown, ack: unknown) =>
      ordered(async () => {
        const v = ScreenShareSchema.safeParse(raw);
        if (!v.success) return;
        const b = await pair.store.change(p.id, (s) => {
          const row = s.bindings.find(
            (x) =>
              x.id === v.data.bindingId && x.host === p.socket && x.webAuth === p.authSessionId,
          );
          if (!row) return null;
          if ((v.data.sequence ?? 0) < (row.shareSequence ?? 0)) return null;
          row.shareSequence = v.data.sequence;
          if (row.live !== v.data.live) {
            row.live = v.data.live;
            row.revision++;
            row.since = +pair.time.now();
          }
          return row;
        });
        if (typeof ack === 'function') ack(Boolean(b));
        if (b) await pair.observe(p.id, b);
      }),
    );
    socket.on('screen:refresh', (raw: unknown) =>
      run(async () => {
        const v = ScreenReleaseSchema.safeParse(raw);
        if (!v.success) return;
        const row = (await pair.store.read(p.id)).bindings.find(
          (x) => x.id === v.data.bindingId && x.host === p.socket && x.webAuth === p.authSessionId,
        );
        if (row) await pair.observe(p.id, row);
      }),
    );
  }
  socket.on('screen:release', (raw: unknown) =>
    run(async () => {
      const v = ScreenReleaseSchema.safeParse(raw);
      if (!v.success) return;
      const active = await pair.access.activeScreen(p.id);
      const b = await pair.store.change(p.id, (s) => {
        s.browserOnly = s.browserOnly?.filter(
          (x) => !(x.id === v.data.bindingId && x.host === p.socket && x.auth === p.authSessionId),
        );
        const row = s.bindings.find(
          (x) => x.id === v.data.bindingId && (p.socket === x.host || p.socket === x.source),
        );
        if (!row) return null;
        if (!active || active.sessionId !== row.sessionId)
          s.bindings = s.bindings.filter((x) => x !== row);
        row.live = false;
        row.privacy = 'UNKNOWN';
        row.readiness = 'MISSING';
        row.revision++;
        return row;
      });
      if (b) {
        pair.status(b);
        await pair.observe(p.id, b);
      }
    }),
  );
  socket.on('disconnect', () => {
    disconnected = true;
    const at = pair.time.now();
    const id = randomUUID();
    let last: boolean | undefined;
    let seen: Set<string> | undefined;
    let saved = false;
    pair.observer.journal(async () => {
      if (saved) {
        await pair.flushLoss(p.id);
        return;
      }
      if (last === undefined)
        last = Boolean(device && !(await pair.io.hasScreenSocket(installationRoom(p.id, device))));
      if (!seen) {
        seen = await observedBindingsAtLoss(
          (await pair.store.read(p.id)).bindings,
          p.socket,
          device,
          last,
          +at,
          (source) =>
            device
              ? pair.io.hasScreenSocket(installationRoom(p.id, device), source)
              : Promise.resolve(false),
        );
      }
      const affected = await pair.store.change(p.id, (s) => {
        s.browserOnly = s.browserOnly?.filter((x) => x.host !== p.socket);
        s.pending = s.pending.filter((c) => c.host !== p.socket);
        const rows = s.bindings.filter(
          (x) =>
            seen?.has(x.id) &&
            (x.host === p.socket || x.source === p.socket || (last && x.device === device)),
        );
        for (const row of rows) {
          if (last && row.device === device) {
            s.losses ??= [];
            if (!s.losses.some((l) => l.connectionId === row.host && l.sessionId === row.sessionId))
              s.losses.push({
                id,
                userId: p.id,
                connectionId: row.host,
                sessionId: row.sessionId,
                at: +at,
              });
          }
          row.live = false;
          row.privacy = 'UNKNOWN';
          row.readiness = 'MISSING';
          row.revision++;
          if (row.source === p.socket || last) row.source = '';
        }
        s.bindings = s.bindings.filter(
          (x) => !rows.includes(x) || x.sessionId || x.host !== p.socket,
        );
        return rows;
      });
      saved = true;
      for (const b of affected) {
        pair.status(b);
        if (last && device === b.device) await pair.flushLoss(p.id);
        else if (b.source) await pair.observe(p.id, b);
      }
    });
  });
}
