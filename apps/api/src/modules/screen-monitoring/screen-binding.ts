import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ScreenTrackRequestSchema, ScreenTrackReplySchema } from '@fokuslah/schemas';
import { AppException } from '../../common/errors/app.exception';
import { RealtimeEmitter } from '../../infrastructure/realtime/realtime-emitter';
import { ScreenSessionAccessRepository } from './screen-session-access.repository';
import { ScreenBindingStore } from './screen-binding-store';

export interface ScreenLease {
  eligibleSince: Date;
  signal: AbortSignal;
  rollbackPin?: () => Promise<void>;
  recheck: () => Promise<boolean>;
  pinSession: (sessionId: string) => Promise<void>;
}

/** CR-0024: browser-only leases only. The extension-bound lease (pairing,
 * sampling, privacy witnesses and enrichment context) is removed. */
@Injectable()
export class ScreenBinding {
  constructor(
    private readonly store: ScreenBindingStore,
    private readonly io: RealtimeEmitter,
    private readonly access: ScreenSessionAccessRepository,
  ) {}

  watchConsent(owner: string, abort: () => void) {
    return this.io.watchScreenConsent(owner, abort);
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
      const s = await this.store.read(userId);
      return s.browserOnly?.find(
        (x) => x.auth === auth && x.host === host && x.sessionId === pinned,
      );
    };
    const lease = await read();
    if (!lease || !Number.isFinite(lease.since)) throw denied();
    const abort = new AbortController();
    const recheck = async () => {
      if (abort.signal.aborted || !(await this.io.hasScreenSocket('auth:' + auth, host)))
        return false;
      const request = ScreenTrackRequestSchema.parse({ requestId: randomUUID() });
      const r = ScreenTrackReplySchema.safeParse(
        await this.io.screenReply(host, 'screen:track-request', request),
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
        await this.store.change(userId, (s) => {
          s.browserOnly = s.browserOnly?.filter((x) => x.id !== lease.id || x.sessionId !== pinned);
        });
      },
      eligibleSince: new Date(lease.since),
      signal: abort.signal,
      recheck,
      pinSession: async (id) => {
        await this.store.change(userId, (s) => {
          const row = s.browserOnly?.find(
            (x) => x.id === lease.id && x.host === host && x.auth === auth && !x.sessionId,
          );
          if (!row) throw denied();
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
    purpose: 'start' | 'resume' | 'upload',
  ): Promise<ScreenLease> {
    if (!authSessionId || !connectionId)
      throw new AppException(
        purpose === 'upload' ? 'SESSION_NOT_HOST' : 'SCREEN_EXTENSION_NOT_READY',
      );
    return this.requireBrowserOnly(userId, authSessionId, connectionId, sessionId);
  }
}
