import type { ServerToClientEventName, ServerToClientEvents } from '@fokuslah/contracts';
import { Inject, Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { createAdapter } from '@socket.io/redis-adapter';
import type Redis from 'ioredis';
import type { Server } from 'socket.io';
import { REDIS } from '../redis/redis.module';

@Injectable()
export class RealtimeEmitter implements OnApplicationShutdown {
  private server?: Server;
  private subscriber?: Redis;

  constructor(@Inject(REDIS) private readonly publisher: Redis) {}

  bind(server: Server): void {
    this.server = server;
  }

  /** Register Redis pub/sub once, after socket authentication or on first emission. */
  enableAdapter(): void {
    if (!this.server) throw new Error('Realtime gateway is not active');
    if (this.subscriber) return;
    const subscriber = this.publisher.duplicate();
    subscriber.on('error', () => Logger.warn('Realtime subscription unavailable', 'Realtime'));
    this.server.adapter(createAdapter(this.publisher, subscriber));
    this.subscriber = subscriber;
  }

  toUser<K extends ServerToClientEventName>(
    userId: string,
    event: K,
    ...args: Parameters<ServerToClientEvents[K]>
  ): void {
    this.enableAdapter();
    this.server?.to(`user:${userId}`).emit(event, ...args);
  }

  onApplicationShutdown(): void {
    this.subscriber?.disconnect();
  }
}
