import { Inject } from '@nestjs/common';
import { WebSocketGateway, type OnGatewayConnection, type OnGatewayInit } from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { API_ENV, type ApiEnv } from '../../config/env';
import { AuthTokenService } from '../../modules/auth/auth-token.service';
import { RealtimeEmitter } from './realtime-emitter';

type AuthenticatedSocket = Socket & {
  data: { user?: { id: string; status: string; authSessionId: string } };
};

@WebSocketGateway({ path: '/socket.io' })
export class RealtimeGateway
  implements OnGatewayInit<Server>, OnGatewayConnection<AuthenticatedSocket>
{
  constructor(
    @Inject(API_ENV) private readonly env: ApiEnv,
    private readonly emitter: RealtimeEmitter,
    private readonly tokens: AuthTokenService,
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
  }
}
