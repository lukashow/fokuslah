import { Inject } from '@nestjs/common';
import { WebSocketGateway, type OnGatewayInit } from '@nestjs/websockets';
import type { Server } from 'socket.io';
import { API_ENV, type ApiEnv } from '../../config/env';
import { RealtimeEmitter } from './realtime-emitter';

@WebSocketGateway({ path: '/socket.io' })
export class RealtimeGateway implements OnGatewayInit<Server> {
  constructor(
    @Inject(API_ENV) private readonly env: ApiEnv,
    private readonly emitter: RealtimeEmitter,
  ) {}

  afterInit(server: Server): void {
    // Default deny until the auth WP can authenticate JWTs and apply account gates.
    // No subscriptions, rooms or event handlers are available to unauthenticated clients.
    server.use((_socket, next) =>
      next(Object.assign(new Error('Unauthenticated'), { data: { code: 'UNAUTHENTICATED' } })),
    );
    if (this.env.OPENAPI_GENERATE) return;
    this.emitter.bind(server);
    server.use((_socket, next) => {
      this.emitter.enableAdapter();
      next();
    });
  }
}
