import { Inject, Logger, Optional } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { WebSocketGateway, type OnGatewayConnection, type OnGatewayInit } from '@nestjs/websockets';
import {
  COMPANION_CALIBRATION_MIN_INTERVAL_SECONDS,
  REALTIME_RATE_AUTHENTICATED_MULTIPLIER,
  type AuthClientType,
} from '@fokuslah/shared';
import {
  CompanionCalibrationSchema,
  CompanionCheckResetSchema,
  CompanionHandProfileSchema,
  CompanionSignalSchema,
  SessionHeartbeatEventSchema,
  SessionHostEventSchema,
  type CompanionCalibration,
  type CompanionHandProfile,
} from '@fokuslah/schemas';
import type { Server, Socket } from 'socket.io';
import { API_ENV, type ApiEnv } from '../../config/env';
import { AuthTokenService } from '../../modules/auth/auth-token.service';
import { CURRENT_ENFORCEMENT_SCHEMA_VERSION } from '../../modules/enforcement/legacy-extension-state';
import { KeepLatestThrottle } from './keep-latest';
import { RealtimeEmitter } from './realtime-emitter';
import { bindEnforcementAck } from './enforcement-ack.handler';
import {
  REALTIME_COMPANION_HANDLER,
  type RealtimeCompanionHandler,
} from './realtime-companion.handler';
import {
  REALTIME_DEVICE_PRESENCE_HANDLER,
  type RealtimeDevicePresenceHandler,
} from './realtime-device-presence.handler';
import { REALTIME_SESSION_HANDLER, type RealtimeSessionHandler } from './realtime-session.handler';
import { bindScreenSocket } from './screen-socket.handler';

type SocketUser = {
  id: string;
  status: string;
  authSessionId: string;
  clientType: AuthClientType;
};
type AuthenticatedSocket = Socket & {
  data: { user?: SocketUser; deviceId?: string; legacyEnforcementState?: boolean };
};

/** realtime.md §4: inbound heartbeat limit is one per 5 s per socket. */
const HEARTBEAT_MIN_INTERVAL_MS = 5000;
/**
 * realtime.md §3 (CR-0021): every gateway socket is authenticated (unauthenticated
 * connections are disconnected), so inbound event budgets are doubled.
 * A short episode (two state changes 0.4 s apart, AC-ATT-16) passes; only
 * pathological flapping is dropped.
 */
const SIGNAL_MAX_PER_SECOND = 2 * REALTIME_RATE_AUTHENTICATED_MULTIPLIER;
const CALIBRATION_INTERVAL_MS =
  (COMPANION_CALIBRATION_MIN_INTERVAL_SECONDS * 1000) / REALTIME_RATE_AUTHENTICATED_MULTIPLIER;

function reject(code: string, message: string): Error {
  return Object.assign(new Error(message), { data: { code } });
}

@WebSocketGateway({ path: '/socket.io' })
export class RealtimeGateway
  implements OnGatewayInit<Server>, OnGatewayConnection<AuthenticatedSocket>
{
  private readonly logger = new Logger(RealtimeGateway.name);

  constructor(
    @Inject(API_ENV) private readonly env: ApiEnv,
    private readonly emitter: RealtimeEmitter,
    private readonly tokens: AuthTokenService,
    /** Optional so unit tests can construct the gateway without a Nest container. */
    @Optional() private readonly moduleRef?: ModuleRef,
  ) {}

  afterInit(server: Server): void {
    if (this.env.OPENAPI_GENERATE) return;
    this.emitter.bind(server);
    // realtime.md §2: verify the JWT, apply the account-status gate, reject otherwise.
    server.use((socket, next) => {
      const token = (socket.handshake.auth as { token?: unknown }).token;
      const user = typeof token === 'string' ? this.tokens.verifyAccessToken(token) : null;
      if (!user) {
        next(reject('UNAUTHENTICATED', 'Unauthenticated'));
        return;
      }
      if (user.status === 'PENDING_VERIFICATION') {
        next(reject('AUTH_EMAIL_NOT_VERIFIED', 'Email not verified'));
        return;
      }
      if (user.status === 'PENDING_DELETION') {
        next(reject('ACCOUNT_PENDING_DELETION', 'Account pending deletion'));
        return;
      }
      const attach = () => {
        (socket as AuthenticatedSocket).data.user = {
          id: user.id,
          status: user.status,
          authSessionId: user.authSessionId,
          clientType: user.clientType,
        };
        next();
      };
      if (user.clientType !== 'CAMERA_COMPANION') {
        const devices = this.devicePresenceHandler();
        if (devices && (user.clientType === 'EXTENSION' || user.clientType === 'ANDROID')) {
          // Resolve registration before the Socket.IO connect packet. A rotating browser
          // keeps its previous connection until a registered replacement has joined.
          const required =
            user.clientType === 'EXTENSION' &&
            (socket.handshake.auth as { requireRegisteredDevice?: unknown })
              .requireRegisteredDevice === true;
          void devices
            .findDeviceByAuthSession(user.id, user.authSessionId)
            .then((device) => {
              if (device?.userId === user.id)
                (socket as AuthenticatedSocket).data.deviceId = device.id;
              else if (required) {
                next(reject('DEVICE_NOT_FOUND', 'Registered device required'));
                return;
              }
              attach();
            })
            .catch(() => next(reject('INTERNAL_ERROR', 'Device registration unavailable')));
        } else attach();
        return;
      }
      // realtime.md §2–3: a companion token is valid only while its auth session row is
      // unrevoked, unexpired and (if bound) its session is still active.
      const companions = this.companionHandler();
      if (!companions) {
        next(reject('FORBIDDEN', 'Forbidden'));
        return;
      }
      companions
        .authorize(user.id, user.authSessionId)
        .then((ok) => (ok ? attach() : next(reject('FORBIDDEN', 'Forbidden'))))
        .catch(() => next(reject('FORBIDDEN', 'Forbidden')));
    });
    // Install the shared adapter before any socket exists (realtime.md §1).
    this.emitter.enableAdapter();
  }

  handleConnection(socket: AuthenticatedSocket): void {
    const user = socket.data.user;
    if (!user) {
      socket.disconnect(true);
      return;
    }
    // The auth room lets a revocation end this socket immediately (realtime.md §2).
    if (user.authSessionId) void socket.join(`auth:${user.authSessionId}`);
    if (user.clientType === 'CAMERA_COMPANION') {
      this.bindCompanionEvents(socket, user);
      return;
    }
    // realtime.md §3: user room, plus a per-client-type room for targeted delivery.
    void socket.join(`user:${user.id}`);
    void socket.join(`client:${user.id}:${user.clientType}`);
    // Device presence for EXTENSION and ANDROID sockets (FR-DEV-06).
    if (user.clientType === 'EXTENSION' || user.clientType === 'ANDROID') {
      this.bindDevicePresence(socket, user);
    }
    // Use the signed client type, never a client-supplied room/device claim.
    if (
      this.env.FEATURE_BROWSER_ENFORCEMENT &&
      (user.clientType === 'WEB' || user.clientType === 'EXTENSION')
    ) {
      const schemaVersion = (
        socket.handshake?.auth as { enforcementSchema?: unknown } | undefined
      )?.enforcementSchema;
      if (
        user.clientType === 'EXTENSION' &&
        String(schemaVersion ?? '') !== CURRENT_ENFORCEMENT_SCHEMA_VERSION
      ) {
        socket.data.legacyEnforcementState = true;
      }
      void socket.join(`enforcement:browser:${user.id}`);
      if (user.clientType === 'WEB') void socket.join(`enforcement:host:${user.id}`);
      bindEnforcementAck(socket, user, this.moduleRef, this.env);
      bindScreenSocket(socket, user, this.moduleRef);
    }
    if (this.env.FEATURE_ENFORCEMENT) {
      if (user.clientType === 'WEB') void socket.join(`enforcement:host:${user.id}`);
      if (user.clientType === 'ANDROID') {
        void socket.join(`enforcement:android:${user.id}`);
        bindEnforcementAck(socket, user, this.moduleRef, this.env);
      }
    }
    this.bindSessionEvents(socket, user.id);
    // realtime.md §2: hand profiles and check resets come from the user's web sockets only.
    if (user.clientType === 'WEB') this.bindHostCompanionEvents(socket, user.id);
  }

  private bindSessionEvents(socket: AuthenticatedSocket, userId: string): void {
    const handler = this.sessionHandler();
    if (!handler) return;
    let lastHeartbeatAt = 0;

    let hostedSession: string | undefined;
    let closing = false;
    let hostWork = Promise.resolve();
    socket.on('session:host', (payload: unknown) => {
      const parsed = SessionHostEventSchema.safeParse(payload);
      if (!parsed.success) {
        this.logger.warn('Dropped invalid session:host payload');
        return;
      }
      const sessionId = parsed.data.sessionId;
      // Serialize claims and release: a slow claim must not undo a later claim or a disconnect.
      hostWork = hostWork.then(() =>
        this.dispatch('session:host', async () => {
          if (closing || !(await handler.registerHost(userId, socket.id, sessionId)) || closing)
            return;
          if (hostedSession && hostedSession !== sessionId)
            await socket.leave(`session:${hostedSession}`);
          await socket.join(`session:${sessionId}`);
          hostedSession = sessionId;
          if (!closing) await this.companionHandler()?.hostRegistered(userId, sessionId, socket.id);
        }),
      );
      return hostWork;
    });

    socket.on('disconnect', () => {
      closing = true;
      return hostWork.then(() =>
        this.dispatch('session:disconnect', () => handler.releaseHost(userId, socket.id)),
      );
    });

    socket.on('session:heartbeat', (payload: unknown) => {
      const parsed = SessionHeartbeatEventSchema.safeParse(payload);
      if (!parsed.success) {
        this.logger.warn('Dropped invalid session:heartbeat payload');
        return;
      }
      const now = Date.now();
      if (now - lastHeartbeatAt < HEARTBEAT_MIN_INTERVAL_MS) return;
      lastHeartbeatAt = now;
      void this.dispatch('session:heartbeat', () =>
        handler.heartbeat(userId, socket.id, parsed.data.sessionId),
      );
    });
  }

  /** Camera companion socket: own room, emits signals and calibration only (realtime.md §2–3). */
  private bindCompanionEvents(socket: AuthenticatedSocket, user: SocketUser): void {
    const handler = this.companionHandler();
    if (!handler) {
      socket.disconnect(true);
      return;
    }
    const companionId = user.authSessionId;
    void socket.join(`companion:${companionId}`);
    void this.dispatch('companion:connect', () => handler.announce(user.id, companionId, true));

    const recentSignals: number[] = [];
    socket.on('companion:signal', (payload: unknown) => {
      const parsed = CompanionSignalSchema.safeParse(payload);
      if (!parsed.success) {
        this.logger.warn('Dropped invalid companion:signal payload');
        return;
      }
      const now = Date.now();
      while (recentSignals.length > 0 && now - (recentSignals[0] ?? 0) >= 1000)
        recentSignals.shift();
      if (recentSignals.length >= SIGNAL_MAX_PER_SECOND) return;
      recentSignals.push(now);
      void this.dispatch('companion:signal', async () => {
        await handler.relaySignal(user.id, companionId, parsed.data);
      });
    });

    const calibration = new KeepLatestThrottle<CompanionCalibration>(
      CALIBRATION_INTERVAL_MS,
      (value) =>
        void this.dispatch('companion:calibration', async () => {
          await handler.relayCalibration(user.id, companionId, value);
        }),
    );
    socket.on('companion:calibration', (payload: unknown) => {
      const parsed = CompanionCalibrationSchema.safeParse(payload);
      if (!parsed.success) {
        this.logger.warn('Dropped invalid companion:calibration payload');
        return;
      }
      calibration.push(parsed.data);
    });

    socket.on('disconnect', () => {
      calibration.dispose();
      void this.dispatch('companion:disconnect', () =>
        handler.announce(user.id, companionId, false),
      );
    });
  }

  /** Host → companion messages from the user's own (web) sockets (FR-ATT-15, BR-MON-23). */
  private bindHostCompanionEvents(socket: AuthenticatedSocket, userId: string): void {
    const handler = this.companionHandler();
    if (!handler) return;
    const profiles = new Map<string, KeepLatestThrottle<CompanionHandProfile>>();

    socket.on('companion:hand-profile', (payload: unknown) => {
      const parsed = CompanionHandProfileSchema.safeParse(payload);
      if (!parsed.success) {
        this.logger.warn('Dropped invalid companion:hand-profile payload');
        return;
      }
      const target = parsed.data.companionId;
      let throttle = profiles.get(target);
      if (!throttle) {
        throttle = new KeepLatestThrottle<CompanionHandProfile>(
          CALIBRATION_INTERVAL_MS,
          (value) =>
            void this.dispatch('companion:hand-profile', async () => {
              if (await handler.canAddress(userId, socket.id, value.companionId)) {
                this.emitter.toCompanion(value.companionId, 'companion:hand-profile', value);
              }
            }),
        );
        profiles.set(target, throttle);
      }
      throttle.push(parsed.data);
    });

    socket.on('companion:check-reset', (payload: unknown) => {
      const parsed = CompanionCheckResetSchema.safeParse(payload);
      if (!parsed.success) {
        this.logger.warn('Dropped invalid companion:check-reset payload');
        return;
      }
      const { companionId, sessionId } = parsed.data;
      void this.dispatch('companion:check-reset', async () => {
        // Only the session host may reset a bound companion's window; not rate-limited.
        if (await handler.canAddress(userId, socket.id, companionId, sessionId)) {
          this.emitter.toCompanion(companionId, 'companion:check-reset', parsed.data);
        }
      });
    });

    socket.on('disconnect', () => {
      for (const throttle of profiles.values()) throttle.dispose();
    });
  }

  private bindDevicePresence(socket: AuthenticatedSocket, user: SocketUser): void {
    const deviceId = socket.data.deviceId;
    const handler = this.devicePresenceHandler();
    if (!deviceId || !handler) return;
    void socket.join(`device:${deviceId}`);
    socket.once('disconnect', () => {
      void this.dispatch('device:disconnect', () =>
        handler.deviceDisconnected(user.id, deviceId, socket.id),
      );
    });
    void this.dispatch('device:connect', () =>
      handler.deviceConnected(user.id, deviceId, socket.id),
    );
  }

  private devicePresenceHandler(): RealtimeDevicePresenceHandler | undefined {
    return this.resolve<RealtimeDevicePresenceHandler>(REALTIME_DEVICE_PRESENCE_HANDLER);
  }

  private sessionHandler(): RealtimeSessionHandler | undefined {
    return this.resolve<RealtimeSessionHandler>(REALTIME_SESSION_HANDLER);
  }

  private companionHandler(): RealtimeCompanionHandler | undefined {
    return this.resolve<RealtimeCompanionHandler>(REALTIME_COMPANION_HANDLER);
  }

  private resolve<T>(token: symbol): T | undefined {
    try {
      return this.moduleRef?.get<T>(token, { strict: false });
    } catch {
      // Feature modules are optional for gateway-only deployments/tests.
      return undefined;
    }
  }

  private async dispatch(event: string, run: () => Promise<void>): Promise<void> {
    try {
      await run();
    } catch {
      // realtime.md §4: invalid or unauthorised payloads are dropped, never thrown to the client.
      this.logger.warn(`Dropped rejected ${event} payload`);
    }
  }
}
