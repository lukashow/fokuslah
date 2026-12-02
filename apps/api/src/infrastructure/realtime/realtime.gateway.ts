import { Inject, Logger, Optional } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { WebSocketGateway, type OnGatewayConnection, type OnGatewayInit } from '@nestjs/websockets';
import { SessionHeartbeatEventSchema, SessionHostEventSchema } from '@fokuslah/schemas';
import type { AuthClientType } from '@fokuslah/shared';
import type { Server, Socket } from 'socket.io';
import { API_ENV, type ApiEnv } from '../../config/env';
import { AuthTokenService } from '../../modules/auth/auth-token.service';
import { RealtimeEmitter } from './realtime-emitter';
import { bindEnforcementAck } from './enforcement-ack.handler';
import { bindScreenSocket } from './screen-socket.handler';
import { REALTIME_SESSION_HANDLER, type RealtimeSessionHandler } from './realtime-session.handler';

type AuthenticatedSocket = Socket & {
  data: {
    user?: { id: string; status: string; authSessionId: string; clientType: AuthClientType };
  };
};

/** realtime.md §4: inbound heartbeat limit is one per 5 s per socket. */
const HEARTBEAT_MIN_INTERVAL_MS = 5000;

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
        next(Object.assign(new Error('Unauthenticated'), { data: { code: 'UNAUTHENTICATED' } }));
        return;
      }
      if (user.clientType === 'CAMERA_COMPANION') {
        // realtime.md §3: companion sockets never join user rooms (M3 binds them to a session).
        next(Object.assign(new Error('Forbidden'), { data: { code: 'FORBIDDEN' } }));
        return;
      }
      if (user.status === 'PENDING_VERIFICATION') {
        next(
          Object.assign(new Error('Email not verified'), {
            data: { code: 'AUTH_EMAIL_NOT_VERIFIED' },
          }),
        );
        return;
      }
      if (user.status === 'PENDING_DELETION') {
        next(
          Object.assign(new Error('Account pending deletion'), {
            data: { code: 'ACCOUNT_PENDING_DELETION' },
          }),
        );
        return;
      }
      (socket as AuthenticatedSocket).data.user = {
        id: user.id,
        status: user.status,
        authSessionId: user.authSessionId,
        clientType: user.clientType,
      };
      next();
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
    // realtime.md §3: every authenticated socket joins its user room and the
    // session room used to disconnect it when the auth session is revoked.
    void socket.join(`user:${user.id}`);
    if (user.authSessionId) void socket.join(`auth:${user.authSessionId}`);
    // Use the signed client type, never a client-supplied room/device claim.
    if (
      this.env.FEATURE_BROWSER_ENFORCEMENT &&
      (user.clientType === 'WEB' || user.clientType === 'EXTENSION')
    ) {
      void socket.join(`enforcement:browser:${user.id}`);
      if (user.clientType === 'WEB') void socket.join(`enforcement:host:${user.id}`);
      bindEnforcementAck(socket, user, this.moduleRef, this.env);
      bindScreenSocket(socket, user, this.moduleRef);
    }
    this.bindSessionEvents(socket, user.id);
  }

  private bindSessionEvents(socket: AuthenticatedSocket, userId: string): void {
    const handler = this.sessionHandler();
    if (!handler) return;
    let lastHeartbeatAt = 0;

    let hostedSession: string | undefined;
    socket.on('session:host', (payload: unknown) => {
      const parsed = SessionHostEventSchema.safeParse(payload);
      if (!parsed.success) {
        this.logger.warn('Dropped invalid session:host payload');
        return;
      }
      if (hostedSession && hostedSession !== parsed.data.sessionId) {
        void socket.leave(`session:${hostedSession}`);
      }
      hostedSession = parsed.data.sessionId;
      void socket.join(`session:${hostedSession}`);
      void this.dispatch('session:host', () =>
        handler.registerHost(userId, socket.id, parsed.data.sessionId),
      );
    });

    socket.on('disconnect', () => {
      void this.dispatch('session:disconnect', () => handler.releaseHost(userId, socket.id));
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

  private sessionHandler(): RealtimeSessionHandler | undefined {
    try {
      return this.moduleRef?.get<RealtimeSessionHandler>(REALTIME_SESSION_HANDLER, {
        strict: false,
      });
    } catch {
      // The focus-sessions module is optional for gateway-only deployments/tests.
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
