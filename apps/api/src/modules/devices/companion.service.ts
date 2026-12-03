import { randomUUID } from 'node:crypto';
import { Injectable, Logger, Optional } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import {
  COMPANION_BIND_WINDOW_MINUTES,
  COMPANION_MAX_HOURS,
  COMPANION_OFFER_TTL_SECONDS,
} from '@fokuslah/shared';
import type {
  CompanionCalibration,
  CompanionClaimResult,
  CompanionOffer,
  CompanionSignal,
  CreateCompanionOfferInput,
} from '@fokuslah/schemas';
import { Clock } from '../../common/clock/clock';
import type { CurrentUser } from '../../common/auth/current-user.decorator';
import { AppException } from '../../common/errors/app.exception';
import { RealtimeEmitter } from '../../infrastructure/realtime/realtime-emitter';
import type { RealtimeCompanionHandler } from '../../infrastructure/realtime/realtime-companion.handler';
import { AuthTokenService, generateToken, hashToken } from '../auth/auth-token.service';
import { PUSH_SENDER, type PushSender } from '../notifications/push-sender';
import { CompanionRepository, type CompanionOfferRow } from './companion.repository';

type OfferBody = Omit<CompanionOffer, 'expiresAt' | 'acceptedAt' | 'createdAt'> & {
  expiresAt: Date;
  acceptedAt: Date | null;
  createdAt: Date;
};
type ClaimBody = Omit<CompanionClaimResult, 'expiresAt'> & { expiresAt: Date };

const OFFER_AUDIENCE = ['ANDROID'] as const;
const CLOSE_AUDIENCE = ['ANDROID', 'WEB'] as const;

/** Companion Offers (BR-PAIR-06, FR-DEV-09/10) and camera companion relay (BR-PAIR-03, FR-ATT-09/15). */
@Injectable()
export class CompanionService implements RealtimeCompanionHandler {
  private readonly logger = new Logger(CompanionService.name);

  constructor(
    private readonly repository: CompanionRepository,
    private readonly realtime: RealtimeEmitter,
    private readonly tokens: AuthTokenService,
    private readonly clock: Clock,
    @Optional() private readonly moduleRef?: ModuleRef,
  ) {}

  async createOffer(user: CurrentUser, input: CreateCompanionOfferInput): Promise<OfferBody> {
    const sessionId = input.focusSessionId ?? null;
    if (sessionId && !(await this.repository.activeSession(user.id, sessionId))) {
      throw new AppException('SESSION_NOT_FOUND');
    }
    const now = this.clock.now();
    await this.expireFor(user.id, now);
    const expiresAt = new Date(now.getTime() + COMPANION_OFFER_TTL_SECONDS * 1000);
    const { offer, superseded } = await this.repository.createOffer(
      user.id,
      sessionId,
      now,
      expiresAt,
    );
    for (const old of superseded) this.emitClosed(user.id, old);
    this.realtime.toUserClients(user.id, OFFER_AUDIENCE, 'companion:offer', {
      offerId: offer.id,
      expiresAt: offer.expiresAt.toISOString(),
      focusSessionId: offer.focusSessionId,
    });
    void this.pushFcmData(user.id, {
      type: 'companion:offer',
      offerId: offer.id,
      expiresAt: offer.expiresAt.toISOString(),
      ...(offer.focusSessionId ? { focusSessionId: offer.focusSessionId } : {}),
    });
    return this.toBody(offer);
  }

  async cancelOffer(user: CurrentUser, id: string): Promise<void> {
    const now = this.clock.now();
    await this.expireFor(user.id, now);
    const closed = await this.repository.cancelOffer(user.id, id, now);
    if (closed) {
      this.emitClosed(user.id, closed);
      return;
    }
    if (!(await this.repository.findOffer(user.id, id))) {
      throw new AppException('COMPANION_OFFER_NOT_FOUND');
    }
  }

  /** FR-DEV-10: the caller must be the user's own registered, unrevoked Android device. */
  async acceptOffer(user: CurrentUser, id: string): Promise<ClaimBody> {
    const device = await this.repository.androidDevice(user.id, user.authSessionId);
    if (!device) throw new AppException('COMPANION_OFFER_NOT_FOUND');
    const now = this.clock.now();
    await this.expireFor(user.id, now);
    const accepted = await this.repository.acceptOffer(user.id, id, device.id, now);
    if (!accepted) {
      const existing = await this.repository.findOffer(user.id, id);
      throw new AppException(existing ? 'COMPANION_OFFER_CLOSED' : 'COMPANION_OFFER_NOT_FOUND');
    }
    this.emitClosed(user.id, accepted);

    // A re-offer for a still-active session binds at once; otherwise the companion waits
    // for the next hosted session (BR-PAIR-03).
    const bound =
      accepted.focusSessionId &&
      (await this.repository.activeSession(user.id, accepted.focusSessionId))
        ? accepted.focusSessionId
        : null;
    // The token lives up to COMPANION_MAX_HOURS so a bound companion can reconnect; the
    // bind window is enforced by the auth session row, checked on every connection.
    const tokenExpiresAt = new Date(now.getTime() + COMPANION_MAX_HOURS * 3_600_000);
    const rowExpiresAt = bound
      ? tokenExpiresAt
      : new Date(now.getTime() + COMPANION_BIND_WINDOW_MINUTES * 60_000);
    const session = await this.repository.createCompanionSession({
      userId: user.id,
      deviceId: device.id,
      focusSessionId: bound,
      expiresAt: rowExpiresAt,
      unusableRefreshHash: hashToken(generateToken()),
      familyId: randomUUID(),
      now,
    });
    const issued = this.tokens.signCompanionToken(
      { id: user.id, role: user.role, status: user.status, authSessionId: session.id },
      bound,
      tokenExpiresAt,
    );
    return { accessToken: issued.accessToken, sessionId: bound, expiresAt: tokenExpiresAt };
  }

  /** `companion-offer-expiry` job. */
  async expireOffers(now: Date = this.clock.now()): Promise<number> {
    const expired = await this.repository.expireOffers(now);
    for (const offer of expired) this.emitClosed(offer.userId, offer);
    return expired.length;
  }

  /** Revokes companions past their window or whose bound session ended, and drops their sockets. */
  async revokeStale(now: Date = this.clock.now()): Promise<number> {
    const revoked = await this.repository.revokeStaleCompanions(now);
    for (const id of revoked) this.realtime.disconnectSession(id);
    return revoked.length;
  }

  // ---------------------------------------------------------------------------
  // RealtimeCompanionHandler
  // ---------------------------------------------------------------------------

  async authorize(userId: string, companionId: string) {
    const session = await this.repository.companionSession(companionId);
    const now = this.clock.now();
    if (!session || session.userId !== userId || session.revokedAt || session.expiresAt <= now) {
      return null;
    }
    // FR-DEV-07: removing the accepting phone ends its companion.
    if (!session.deviceActive) {
      await this.repository.revokeCompanion(companionId, now);
      return null;
    }
    if (
      session.focusSessionId &&
      !(await this.repository.activeSession(userId, session.focusSessionId))
    ) {
      await this.repository.revokeCompanion(companionId, now);
      return null;
    }
    return { sessionId: session.focusSessionId };
  }

  async announce(userId: string, companionId: string, connected: boolean): Promise<void> {
    const session = await this.repository.companionSession(companionId);
    if (!session || session.userId !== userId) return;
    const payload = { sessionId: session.focusSessionId, companionId, connected };
    const host = await this.hostOf(userId, session.focusSessionId);
    if (host) this.realtime.toConnection(host, 'companion:status', payload);
    else if (!session.focusSessionId)
      this.realtime.toUserClients(userId, ['WEB'], 'companion:status', payload);
  }

  async hostRegistered(userId: string, sessionId: string, connectionId: string): Promise<void> {
    const active = await this.repository.activeSession(userId, sessionId);
    if (!active || active.hostConnectionId !== connectionId) return;
    const now = this.clock.now();
    const bound = await this.repository.bindUnbound(
      userId,
      sessionId,
      new Date(now.getTime() + COMPANION_MAX_HOURS * 3_600_000),
      now,
    );
    for (const companion of bound)
      this.realtime.toCompanion(companion.id, 'companion:bound', { sessionId });
    // Every companion of this session (newly bound or bound before a host reload) is announced
    // with its real presence, so the host can re-send its profile (FR-ATT-15).
    for (const companionId of await this.repository.boundCompanions(userId, sessionId, now)) {
      this.realtime.toConnection(connectionId, 'companion:status', {
        sessionId,
        companionId,
        connected: await this.realtime.companionConnected(companionId),
      });
    }
  }

  async relaySignal(
    userId: string,
    companionId: string,
    signal: CompanionSignal,
  ): Promise<boolean> {
    const session = await this.repository.companionSession(companionId);
    if (!session || session.userId !== userId || session.revokedAt || !session.deviceActive) {
      return false;
    }
    if (!session.focusSessionId || session.focusSessionId !== signal.sessionId) return false;
    const host = await this.hostOf(userId, session.focusSessionId);
    if (!host) {
      if (!(await this.repository.activeSession(userId, session.focusSessionId))) {
        await this.revokeCompanion(companionId);
      }
      return false;
    }
    this.realtime.toConnection(host, 'companion:signal', { ...signal, companionId });
    return true;
  }

  async relayCalibration(
    userId: string,
    companionId: string,
    calibration: CompanionCalibration,
  ): Promise<boolean> {
    const session = await this.repository.companionSession(companionId);
    if (!session || session.userId !== userId || session.revokedAt || !session.deviceActive) {
      return false;
    }
    const payload = { ...calibration, companionId };
    if (!session.focusSessionId) {
      this.realtime.toUserClients(userId, ['WEB'], 'companion:calibration', payload);
      return true;
    }
    const host = await this.hostOf(userId, session.focusSessionId);
    if (!host) return false;
    this.realtime.toConnection(host, 'companion:calibration', payload);
    return true;
  }

  async canAddress(
    userId: string,
    connectionId: string,
    companionId: string,
    sessionId?: string,
  ): Promise<boolean> {
    const session = await this.repository.companionSession(companionId);
    if (!session || session.userId !== userId || session.revokedAt || !session.deviceActive) {
      return false;
    }
    if (sessionId !== undefined && session.focusSessionId !== sessionId) return false;
    // Once bound, only that session's host socket may address the companion.
    if (!session.focusSessionId) return sessionId === undefined;
    return (await this.hostOf(userId, session.focusSessionId)) === connectionId;
  }

  /** FR-DEV-09: offers past their TTL close with EXPIRED as soon as they are read. */
  private async expireFor(userId: string, now: Date): Promise<void> {
    for (const offer of await this.repository.expireOffers(now, userId)) {
      this.emitClosed(userId, offer);
    }
  }

  private async hostOf(userId: string, sessionId: string | null): Promise<string | null> {
    if (!sessionId) return null;
    return (await this.repository.activeSession(userId, sessionId))?.hostConnectionId ?? null;
  }

  private async revokeCompanion(companionId: string): Promise<void> {
    await this.repository.revokeCompanion(companionId, this.clock.now());
    this.realtime.disconnectSession(companionId);
  }

  private emitClosed(userId: string, offer: CompanionOfferRow): void {
    if (!offer.closedReason) return;
    this.realtime.toUserClients(userId, CLOSE_AUDIENCE, 'companion:offer-closed', {
      offerId: offer.id,
      reason: offer.closedReason,
      deviceId: offer.acceptedByDeviceId,
    });
    void this.pushFcmData(userId, {
      type: 'companion:offer-closed',
      offerId: offer.id,
      reason: offer.closedReason,
      ...(offer.acceptedByDeviceId ? { deviceId: offer.acceptedByDeviceId } : {}),
    });
  }

  private async pushFcmData(userId: string, data: Record<string, string>): Promise<void> {
    if (!this.moduleRef) return;
    let sender: PushSender | undefined;
    try {
      sender = this.moduleRef.get<PushSender>(PUSH_SENDER, { strict: false });
    } catch {
      return;
    }
    if (!sender?.sendData) return;
    try {
      await sender.sendData(userId, data);
    } catch (error) {
      this.logger.warn(
        `Companion FCM push failed for ${data.type}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  private toBody(row: CompanionOfferRow): OfferBody {
    return {
      id: row.id,
      focusSessionId: row.focusSessionId,
      expiresAt: row.expiresAt,
      acceptedByDeviceId: row.acceptedByDeviceId,
      acceptedAt: row.acceptedAt,
      closedReason: row.closedReason,
      createdAt: row.createdAt,
    };
  }
}
