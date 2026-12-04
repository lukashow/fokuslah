import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Clock } from '../../common/clock/clock';
import { RealtimeEmitter } from '../../infrastructure/realtime/realtime-emitter';
import { ScreenSessionAccessRepository } from './screen-session-access.repository';
import { ScreenBindingStore } from './screen-binding-store';

export type Party = { id: string; authSessionId: string; clientType: string; socket: string };

/** CR-0024: browser-only leases only. The extension-bound pairing protocol
 * (challenge, claim, privacy witness, sample, share, observe, loss) is removed;
 * the extension no longer participates in screen monitoring. */
@Injectable()
export class ScreenPairing {
  constructor(
    readonly store: ScreenBindingStore,
    readonly time: Clock,
    readonly io: RealtimeEmitter,
    readonly access: ScreenSessionAccessRepository,
  ) {}

  /** A missing SQL row can be an uncommitted start. Only an observed terminal row may be reaped here. */
  private async reapEndedPin(p: Party) {
    const old = (await this.store.read(p.id)).browserOnly?.find(
      (x) => x.host === p.socket && x.auth === p.authSessionId,
    );
    if (!old?.sessionId || !(await this.access.ended(p.id, old.sessionId))) return;
    await this.store.change(p.id, (s) => {
      s.browserOnly = s.browserOnly?.filter(
        (x) => x.id !== old.id || x.sessionId !== old.sessionId,
      );
    });
  }

  async issueBrowserOnly(p: Party, sessionId?: string) {
    if (
      p.clientType !== 'WEB' ||
      !(await this.io.hasScreenSocket('auth:' + p.authSessionId, p.socket))
    )
      return null;
    await this.reapEndedPin(p);
    const active = await this.access.activeScreen(p.id);
    if (
      sessionId
        ? !active?.browserOnly || active.sessionId !== sessionId || active.host !== p.socket
        : active
    )
      return null;
    const id = randomUUID();
    return this.store.change(p.id, (s) => {
      if (
        s.browserOnly?.some((x) => x.host === p.socket && x.sessionId && x.sessionId !== sessionId)
      )
        return null;
      const others = (s.browserOnly ?? []).filter((row) => row.host !== p.socket);
      if (others.length >= 32) return null;
      s.browserOnly = [
        ...others,
        { id, host: p.socket, auth: p.authSessionId, sessionId, since: +this.time.now() },
      ];
      return { leaseId: id };
    });
  }
}
