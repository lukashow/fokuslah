import type { ClientToServerEvents, ServerToClientEvents } from '@fokuslah/contracts';
import { io, type Socket } from 'socket.io-client';
import { getPublicWebEnv } from './env';

export type WebSocketClient = Socket<ServerToClientEvents, ClientToServerEvents>;

export function createRealtimeSocket(token: string): WebSocketClient {
  return io(getPublicWebEnv().realtimeOrigin, {
    autoConnect: false,
    forceNew: true,
    transports: ['websocket', 'polling'],
    tryAllTransports: true,
    auth: { token, clientType: 'WEB' },
  });
}
