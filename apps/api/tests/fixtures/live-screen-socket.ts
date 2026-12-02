import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

// Exercise the real protocol using the browser client distributed with our
// installed socket.io server, not a fake gateway or another dependency.
const load = createRequire(__filename);
const { io } = load(
  join(dirname(load.resolve('socket.io/package.json')), 'client-dist/socket.io.js'),
) as {
  io: (url: string, options: object) => TestSocket;
};
export interface TestSocket {
  id: string;
  on(name: string, fn: (...args: unknown[]) => void): TestSocket;
  emit(name: string, data: unknown): TestSocket;
  timeout(ms: number): { emitWithAck(name: string, data: unknown): Promise<unknown> };
  off(name: string, fn: (...args: unknown[]) => void): TestSocket;
  disconnect(): void;
}
export async function openScreenSocket(origin: string, token: string): Promise<TestSocket> {
  const sock = io(origin, {
    auth: { token },
    transports: ['websocket'],
    reconnection: false,
    forceNew: true,
  });
  await waitForEvent(sock, 'connect');
  return sock;
}
export function waitForEvent(
  sock: TestSocket,
  name: string,
  match = (_v: unknown) => true,
): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const listener = (v: unknown) => {
      if (!match(v)) return;
      clearTimeout(timer);
      sock.off(name, listener);
      resolve(v);
    };
    const timer = setTimeout(() => {
      sock.off(name, listener);
      reject(new Error('No expected ' + name));
    }, 4000);
    sock.on(name, listener);
  });
}
