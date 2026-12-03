import type { ServerToClientEventName, ServerToClientEvents } from '@fokuslah/contracts';
import { Inject, Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { createAdapter } from '@socket.io/redis-adapter';
import type Redis from 'ioredis';
import type { Server } from 'socket.io';
import { REDIS } from '../redis/redis.module';
import { SCREEN_INVALIDATIONS, type ScreenInvalidation } from './screen-invalidation';

@Injectable()
export class RealtimeEmitter implements OnApplicationShutdown {
  private server?: Server;
  private subscriber?: Redis;

  constructor(@Inject(REDIS) private readonly publisher: Redis) {}

  bind(server: Server): void {
    this.server = server;
  }
  async cancelScreenConsent(owner: string, enrichmentOnly: boolean) {
    const message: ScreenInvalidation = [owner, enrichmentOnly ? 'enrichment' : 'base'];
    await this.publisher.publish(SCREEN_INVALIDATIONS, JSON.stringify(message));
  }

  /** Private live delivery only. Never the user/session room, and no delivery queue. */
  toScreenSocket<K extends ServerToClientEventName>(
    id: string,
    event: K,
    data: Parameters<ServerToClientEvents[K]>[0],
  ) {
    this.server?.to(id).volatile.emit(event, data);
  }

  async hasScreenSocket(room: string, id?: string) {
    if (!this.server) return false;
    const sockets = await this.server.in(room).fetchSockets();
    return id ? sockets.some((socket) => socket.id === id) : sockets.length !== 0;
  }

  async screenReply<
    K extends
      | 'screen:context-request'
      | 'screen:surface-request'
      | 'screen:privacy-request'
      | 'screen:ready-request'
      | 'screen:track-request',
  >(id: string, event: K, request: Parameters<ServerToClientEvents[K]>[0]): Promise<unknown> {
    try {
      const answers: unknown[] | undefined = await this.server
        ?.to(id)
        .volatile.timeout(1200)
        .emitWithAck(event, request);
      return answers?.length === 1 ? answers[0] : null;
    } catch {
      return null;
    }
  }

  toEnforcementBrowser(
    userId: string,
    payload: Parameters<ServerToClientEvents['enforcement:state']>[0],
  ) {
    this.server?.to(`enforcement:browser:${userId}`).emit('enforcement:state', payload);
  }

  toEnforcementAndroid(
    userId: string,
    payload: Parameters<ServerToClientEvents['enforcement:state']>[0],
  ) {
    this.server?.to(`enforcement:android:${userId}`).emit('enforcement:state', payload);
  }

  toEnforcementHost(
    userId: string,
    payload: Parameters<ServerToClientEvents['enforcement:device-status']>[0],
  ) {
    this.server?.to(`enforcement:host:${userId}`).emit('enforcement:device-status', payload);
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

  async deviceSocketIds(userId: string): Promise<Set<string>> {
    const server = this.server;
    if (!server) return new Set();
    try {
      const sockets = await server.in(`user:${userId}`).fetchSockets();
      const ids = new Set<string>();
      for (const socket of sockets) {
        const deviceId = (socket.data as { deviceId?: string }).deviceId;
        if (deviceId) ids.add(deviceId);
      }
      return ids;
    } catch {
      Logger.warn('Realtime device presence lookup failed', 'Realtime');
      return new Set();
    }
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
