import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import {
  ScreenContextReplySchema,
  ScreenSurfaceReplySchema,
  ScreenPrivacyReplySchema,
} from '@fokuslah/schemas';
import type { RedactedTabContext } from '@fokuslah/shared';
import { AppException } from '../../common/errors/app.exception';
import type { BoundBrowser } from './screen-binding-store';
import { installationRoom, ScreenPairing } from './screen-pairing';

export interface ScreenPrincipal {
  userId: string;
  authSessionId: string;
  connectionId: string;
  sessionId?: string;
}
export interface ScreenLease {
  eligibleSince: Date;
  signal: AbortSignal;
  release?: () => void;
  recheck?: () => Promise<boolean>;
  rollbackPin?: () => Promise<void>;
  pinSession?: (sessionId: string) => Promise<void>;
  contextForCheck?: () => Promise<RedactedTabContext | null>;
}
type Purpose = 'start' | 'resume' | 'upload';

@Injectable()
export class ScreenBinding {
  constructor(private readonly pair: ScreenPairing) {}
  private async current(p: ScreenPrincipal, purpose: Purpose): Promise<BoundBrowser | null> {
    const state = await this.pair.store.read(p.userId);
    if (state.losses?.length) return null;
    const b = state.bindings.find(
      (x) => x.host === p.connectionId && x.webAuth === p.authSessionId,
    );
    if (
      !b ||
      !b.source ||
      !b.live ||
      b.readiness !== 'READY' ||
      (purpose !== 'start' && (!p.sessionId || b.sessionId !== p.sessionId)) ||
      (purpose === 'upload' && b.privacy !== 'ELIGIBLE')
    )
      return null;
    const valid = await Promise.all([
      this.pair.devices.findBoundBrowser(
        { id: p.userId, authSessionId: b.extensionAuth, clientType: 'EXTENSION' },
        b.device,
        this.pair.time.now(),
      ),
      this.pair.io.hasScreenSocket('auth:' + p.authSessionId, b.host),
      this.pair.io.hasScreenSocket(installationRoom(p.userId, b.device), b.source),
    ]);
    if (!valid.every(Boolean)) return null;
    if (purpose === 'upload') return (await this.pair.sample(p.userId, b)) ? b : null;
    const request = { requestId: randomUUID(), bindingId: b.id };
    const replies = await Promise.all([
      this.pair.io.screenReply(b.source, 'screen:ready-request', request),
      this.pair.io.screenReply(b.host, 'screen:track-request', request),
    ]);
    return replies.every((value) => {
      const r = ScreenPrivacyReplySchema.safeParse(value);
      return r.success && r.data.requestId === request.requestId;
    })
      ? b
      : null;
  }
  acquire(p: ScreenPrincipal, purpose: Purpose): ScreenLease | null | Promise<ScreenLease | null> {
    return this.acquireCurrent(p, purpose);
  }
  private async acquireCurrent(p: ScreenPrincipal, purpose: Purpose): Promise<ScreenLease | null> {
    const snapshot = await this.current(p, purpose);
    if (!snapshot) return null;
    // The lease belongs to these exact values, not a mutable view of the store.
    const b = { ...snapshot };
    const watch = purpose === 'upload' ? await this.pair.store.watch(p.userId, b) : undefined;
    const abort = watch?.abort ?? new AbortController();
    const recheck = async () => {
      const latest = await this.current(p, purpose);
      const current = latest?.id === b.id && latest.revision === b.revision;
      if (!current) abort.abort();
      return current;
    };
    let used = false;
    return {
      eligibleSince: new Date(b.since),
      signal: abort.signal,
      release: watch?.release,
      recheck,
      ...(purpose === 'start'
        ? {
            pinSession: async (sessionId: string) => {
              await this.pair.store.change(p.userId, (s) => {
                const row = s.bindings.find((x) => x.id === b.id && x.revision === b.revision);
                if (!row) throw new AppException('SCREEN_EXTENSION_NOT_READY');
                row.sessionId = sessionId;
              });
            },
          }
        : {}),
      ...(purpose === 'upload'
        ? {
            contextForCheck: async () => {
              if (used || !p.sessionId) return null;
              used = true;
              if (!(await this.pair.access.enrichmentAllowed(p.userId)) || !(await recheck()))
                return null;
              const request = {
                requestId: randomUUID(),
                bindingId: b.id,
                sessionId: p.sessionId,
                generation: b.generation,
              };
              const surface = ScreenSurfaceReplySchema.safeParse(
                await this.pair.io.screenReply(b.host, 'screen:surface-request', request),
              );
              // A display, window or unverified tab must not trigger even a
              // title read on the extension. Obtain host evidence first.
              if (
                !surface.success ||
                surface.data.requestId !== request.requestId ||
                !(await recheck()) ||
                !(await this.pair.access.enrichmentAllowed(p.userId))
              )
                return null;
              const context = ScreenContextReplySchema.safeParse(
                await this.pair.io.screenReply(b.source, 'screen:context-request', request),
              );
              if (
                !context.success ||
                context.data.requestId !== request.requestId ||
                context.data.proof !== surface.data.proof ||
                !(await recheck()) ||
                !(await this.pair.access.enrichmentAllowed(p.userId))
              )
                return null;
              watch?.enrich();
              return context.data.context;
            },
          }
        : {}),
    };
  }
  async requireBrowserOnly(
    userId: string,
    auth: string | undefined,
    host: string | undefined,
    sessionId?: string,
  ): Promise<ScreenLease> {
    const denied = () => new AppException('SCREEN_EXTENSION_NOT_READY');
    if (!auth || !host) throw denied();
    let pinned = sessionId;
    const read = async () => {
      const s = await this.pair.store.read(userId);
      if (s.losses?.length || s.bindings.some((x) => x.host === host)) return undefined;
      return s.browserOnly?.find(
        (x) => x.auth === auth && x.host === host && x.sessionId === pinned,
      );
    };
    const lease = await read();
    if (!lease) throw denied();
    const abort = new AbortController();
    const recheck = async () => {
      if (abort.signal.aborted || !(await this.pair.io.hasScreenSocket('auth:' + auth, host)))
        return false;
      const request = { bindingId: lease.id, requestId: randomUUID() };
      const r = ScreenPrivacyReplySchema.safeParse(
        await this.pair.io.screenReply(host, 'screen:track-request', request),
      );
      const ok =
        r.success && r.data.requestId === request.requestId && (await read())?.id === lease.id;
      if (!ok) abort.abort();
      return ok;
    };
    if (!(await recheck())) throw denied();
    return {
      rollbackPin: async () => {
        if (!pinned || sessionId) return;
        await this.pair.store.change(userId, (s) => {
          s.browserOnly = s.browserOnly?.filter((x) => x.id !== lease.id || x.sessionId !== pinned);
        });
      },
      eligibleSince: this.pair.time.now(),
      signal: abort.signal,
      recheck,
      pinSession: async (id) => {
        await this.pair.store.change(userId, (s) => {
          const row = s.browserOnly?.find(
            (x) => x.id === lease.id && x.host === host && x.auth === auth && !x.sessionId,
          );
          if (!row || s.bindings.some((x) => x.host === host) || s.losses?.length) throw denied();
          row.sessionId = id;
        });
        pinned = id;
      },
    };
  }
  async require(
    userId: string,
    authSessionId: string | undefined,
    connectionId: string | undefined,
    sessionId: string | undefined,
    purpose: Purpose,
  ) {
    if (!authSessionId || !connectionId)
      throw new AppException(
        purpose === 'upload' ? 'SESSION_NOT_HOST' : 'SCREEN_EXTENSION_NOT_READY',
      );
    const lease = await this.acquire({ userId, authSessionId, connectionId, sessionId }, purpose);
    if (!lease || lease.signal.aborted)
      throw new AppException(purpose === 'upload' ? 'FORBIDDEN' : 'SCREEN_EXTENSION_NOT_READY');
    return lease;
  }
}
