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

  /**
   * Register Redis pub/sub once. Must run in `afterInit`, before the first socket
   * is constructed: a Socket snapshots the namespace adapter, so swapping it later
   * leaves earlier sockets outside the shared rooms.
   */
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
    this.server?.to(`user:${userId}`).emit(event, ...args);
  }

  /**
   * Emit a payload that depends on the receiving socket (e.g. `session:updated`
   * with a per-connection `isHost`). Falls back to no delivery when the gateway
   * is not active.
   */
  toUserConnections<K extends ServerToClientEventName>(
    userId: string,
    event: K,
    build: (connectionId: string) => Parameters<ServerToClientEvents[K]>[0],
  ): void {
    const server = this.server;
    if (!server) return;
    void server
      .in(`user:${userId}`)
      .fetchSockets()
      .then((sockets) => {
        for (const socket of sockets) socket.emit(event, build(socket.id));
      })
      .catch(() => Logger.warn('Realtime personal broadcast failed', 'Realtime'));
  }

  /**
   * Deliver to the user's sockets of the given client types only (realtime.md §2,
   * e.g. `companion:offer` to ANDROID sockets). Sockets join `client:{userId}:{clientType}`.
   */
  toUserClients<K extends ServerToClientEventName>(
    userId: string,
    clientTypes: readonly string[],
    event: K,
    ...args: Parameters<ServerToClientEvents[K]>
  ): void {
    const server = this.server;
    if (!server || clientTypes.length === 0) return;
    server.to(clientTypes.map((type) => `client:${userId}:${type}`)).emit(event, ...args);
  }

  /** One camera companion socket (`companion:{authSessionId}`, realtime.md §3). */
  toCompanion<K extends ServerToClientEventName>(
    companionId: string,
    event: K,
    ...args: Parameters<ServerToClientEvents[K]>
  ): void {
    this.server?.to(`companion:${companionId}`).emit(event, ...args);
  }

  /** Whether a camera companion currently has a connected socket (any instance). */
  async companionConnected(companionId: string): Promise<boolean> {
    const server = this.server;
    if (!server) return false;
    try {
      return (await server.in(`companion:${companionId}`).fetchSockets()).length > 0;
    } catch {
      Logger.warn('Realtime presence lookup failed', 'Realtime');
      return false;
    }
  }

  /** One socket by id, e.g. the session host recorded in `hostConnectionId`. */
  toConnection<K extends ServerToClientEventName>(
    connectionId: string,
    event: K,
    ...args: Parameters<ServerToClientEvents[K]>
  ): void {
    this.server?.to(connectionId).emit(event, ...args);
  }

  /** realtime.md §2: revoking an auth session ends its sockets immediately. */
  disconnectSession(authSessionId: string): void {
    this.server?.in(`auth:${authSessionId}`).disconnectSockets(true);
  }

  disconnectUser(userId: string): void {
    this.server?.in(`user:${userId}`).disconnectSockets(true);
  }

  onApplicationShutdown(): void {
    this.subscriber?.disconnect();
  }
}
