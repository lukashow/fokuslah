import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { ExtensionPrivacy, ScreenStatus } from '@fokuslah/schemas';
import { ScreenPrivacyReplySchema } from '@fokuslah/schemas';
import { Clock } from '../../common/clock/clock';
import { ScreenLossRecovery } from './screen-loss-recovery';
import { ScreenLossObserver } from './screen-loss-observer';
import { RealtimeEmitter } from '../../infrastructure/realtime/realtime-emitter';
import type { AckPrincipal } from '../../infrastructure/realtime/enforcement-ack.handler';
import { EnforcementAckRepository } from '../enforcement/enforcement-ack.repository';
import { ScreenSessionAccessRepository } from './screen-session-access.repository';
import { pairKey, ScreenBindingStore, type BoundBrowser } from './screen-binding-store';

export type Party = AckPrincipal & { socket: string };
export const installationRoom = (owner: string, device: string) =>
  'screen-device:' + owner + ':' + device;
@Injectable()
export class ScreenPairing {
  constructor(
    readonly store: ScreenBindingStore,
    readonly time: Clock,
    readonly io: RealtimeEmitter,
    readonly devices: EnforcementAckRepository,
    readonly access: ScreenSessionAccessRepository,
    readonly loss: ScreenLossRecovery,
    readonly observer: ScreenLossObserver,
  ) {}

  async flushLoss(owner: string) {
    await this.loss.applyOwner(owner);
  }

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
      const now = +this.time.now();
      if (
        s.losses?.length ||
        s.browserOnly?.some(
          (x) => x.host === p.socket && x.sessionId && x.sessionId !== sessionId,
        ) ||
        s.bindings.some((b) => b.host === p.socket) ||
        s.pending.some((c) => c.host === p.socket && c.expires > now)
      )
        return null;
      const others = (s.browserOnly ?? []).filter((row) => row.host !== p.socket);
      if (others.length >= 32) return null;
      s.browserOnly = [...others, { id, host: p.socket, auth: p.authSessionId, sessionId }];
      return { leaseId: id };
    });
  }
  async begin(p: Party, challenge: string) {
    if (p.clientType !== 'WEB') return false;
    await this.reapEndedPin(p);
    const now = +this.time.now();
    return this.store.change(p.id, (s) => {
      // Recover a lost fallback ack/release on a fresh setup, but never downgrade a pinned session.
      if (s.browserOnly?.some((x) => x.host === p.socket && x.sessionId)) return false;
      s.browserOnly = s.browserOnly?.filter(
        (x) => x.host !== p.socket || x.auth !== p.authSessionId,
      );
      s.pending = s.pending.filter((c) => c.expires > now && c.host !== p.socket);
      if (s.pending.length >= 32) return false;
      s.pending.push({
        host: p.socket,
        auth: p.authSessionId,
        digest: pairKey(challenge),
        expires: now + 30_000,
      });
      return true;
    });
  }
  async claim(p: Party, challenge: string, device: string) {
    if (
      p.clientType !== 'EXTENSION' ||
      !(await this.devices.findBoundBrowser(p, device, this.time.now()))
    )
      return;
    const active = await this.access.activeScreen(p.id);
    const digest = pairKey(challenge);
    const snapshot = await this.store.read(p.id);
    if (snapshot.losses?.length) {
      await this.flushLoss(p.id);
      if ((await this.store.read(p.id)).losses?.length) return;
    }
    const pending = snapshot.pending.find((c) => c.digest === digest);
    if (!pending || !(await this.io.hasScreenSocket('auth:' + pending.auth, pending.host))) return;
    const previous = snapshot.bindings.find((b) => b.device === device);
    if (
      active &&
      previous?.source &&
      previous.source !== p.socket &&
      !(await this.io.hasScreenSocket(installationRoom(p.id, device), previous.source))
    )
      return;
    const orphan =
      previous &&
      previous.host !== pending.host &&
      !(await this.io.hasScreenSocket('auth:' + previous.webAuth, previous.host))
        ? previous.id
        : null;
    const result = await this.store.change(p.id, (s) => {
      const now = +this.time.now();
      const c = s.pending.find((row) => row.digest === digest && row.expires > now);
      s.pending = s.pending.filter((row) => row.expires > now && row.digest !== digest);
      if (
        !c ||
        s.browserOnly?.some((x) => x.host === c.host) ||
        c.host !== pending.host ||
        c.auth !== pending.auth ||
        s.losses?.length
      )
        return null;
      const prior = s.bindings.find((b) => b.device === device);
      const pinned = active && s.bindings.find((b) => b.sessionId === active.sessionId);
      // An active session may not silently switch to a new installation, even
      // if a process restarted or the user owns both devices.
      if (
        (prior && prior.host !== c.host && prior.id !== orphan) ||
        s.bindings.some((b) => b.host === c.host && b.device !== device) ||
        (active && (active.host !== c.host || pinned?.device !== device))
      )
        return { host: c.host } as const;
      const b: BoundBrowser = {
        attachedAt: now,
        id: randomUUID(),
        host: c.host,
        webAuth: c.auth,
        device,
        extensionAuth: p.authSessionId,
        source: p.socket,
        generation: 0,
        revision: 0,
        privacy: 'UNKNOWN',
        readiness: 'MISSING',
        live: false,
        since: now,
        ...(pinned ? { sessionId: pinned.sessionId } : {}),
      };
      s.bindings = s.bindings.filter((x) => x !== prior);
      s.bindings.push(b);
      return { host: c.host, b } as const;
    });
    if (!result) return;
    if (!result.b) {
      this.io.toScreenSocket(result.host, 'screen:status', {
        bindingId: null,
        challenge,
        privacy: 'UNKNOWN',
        readiness: 'BUSY',
        generation: 0,
      });
      return;
    }
    this.status(result.b, challenge);
    this.io.toScreenSocket(p.socket, 'screen:bound', { bindingId: result.b.id, challenge });
  }
  status(b: BoundBrowser, challenge?: string) {
    const status: ScreenStatus = {
      bindingId: b.id,
      generation: b.generation,
      readiness: b.readiness,
      privacy: b.privacy,
      ...(challenge ? { challenge } : {}),
    };
    this.io.toScreenSocket(b.host, 'screen:status', status);
  }
  async privacy(p: Party, event: ExtensionPrivacy) {
    const b = await this.store.change(p.id, (s) => {
      const row = s.bindings.find(
        (x) =>
          x.id === event.bindingId && x.source === p.socket && x.extensionAuth === p.authSessionId,
      );
      if (!row || event.generation <= row.generation) return null;
      row.generation = event.generation;
      row.readiness = event.readiness;
      row.privacy = event.privacy;
      row.since = +this.time.now();
      row.revision++;
      return row;
    });
    if (b) {
      this.status(b);
      await this.observe(p.id, b);
    }
  }
  async observe(owner: string, b: BoundBrowser) {
    // This grants only a consented focus interval. Eligibility still gates EACH
    // emission on both ends; feeding privacy changes back into this grant would
    // oscillate between observation and suppression on every navigation.
    const allowed =
      b.live && b.source && b.sessionId ? await this.access.observe(owner, b.host) : null;
    const current = (await this.store.read(owner)).bindings.find(
      (x) => x.id === b.id && x.revision === b.revision,
    );
    if (current && b.source)
      this.io.toScreenSocket(b.source, 'screen:observe', {
        bindingId: b.id,
        sessionId: allowed && allowed.sessionId === b.sessionId ? allowed.sessionId : null,
      });
  }

  async sample(owner: string, b: BoundBrowser, tabAt?: string) {
    if (!b.sessionId || !b.live || b.readiness !== 'READY' || b.privacy !== 'ELIGIBLE' || !b.source)
      return false;
    const session = await this.access.observe(owner, b.host);
    if (session?.sessionId !== b.sessionId) return false;
    if (
      !(await this.devices.findBoundBrowser(
        { id: owner, authSessionId: b.extensionAuth, clientType: 'EXTENSION' },
        b.device,
        this.time.now(),
      ))
    )
      return false;
    const request = {
      requestId: randomUUID(),
      bindingId: b.id,
      generation: b.generation,
      sessionId: b.sessionId,
      ...(tabAt ? { tabAt } : {}),
    };
    const ack = ScreenPrivacyReplySchema.safeParse(
      await this.io.screenReply(b.source, 'screen:privacy-request', request),
    );
    return (
      ack.success &&
      ack.data.requestId === request.requestId &&
      (await this.access.observe(owner, b.host))?.sessionId === b.sessionId &&
      (await this.store.read(owner)).bindings.some(
        (x) => x.id === b.id && x.revision === b.revision,
      )
    );
  }
}
