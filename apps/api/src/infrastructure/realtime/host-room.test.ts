import type { ModuleRef } from '@nestjs/core';
import { expect, it, vi } from 'vitest';
import { parseEnv } from '../../config/env';
import type { AuthTokenService } from '../../modules/auth/auth-token.service';
import { REALTIME_COMPANION_HANDLER } from './realtime-companion.handler';
import type { RealtimeEmitter } from './realtime-emitter';
import { REALTIME_SESSION_HANDLER } from './realtime-session.handler';
import { RealtimeGateway } from './realtime.gateway';

const previous = '11111111-1111-4111-8111-111111111111';
const requested = '22222222-2222-4222-8222-222222222222';
const env = parseEnv({
  DATABASE_URL: 'postgresql://localhost/fokuslah_test',
  REDIS_URL: 'redis://localhost/15',
  JWT_ACCESS_SECRET: 'r'.repeat(32),
});
function setup() {
  const registerHost = vi.fn(async () => true);
  const releaseHost = vi.fn();
  const rooms = new Set<string>();
  const hostRegistered = vi.fn((_owner: string, session: string) =>
    rooms.has('session:' + session),
  );
  type Listener = (payload: unknown) => unknown;
  const listeners = new Map<string, Listener[]>();
  const gateway = new RealtimeGateway(
    env,
    {} as RealtimeEmitter,
    {} as AuthTokenService,
    {
      get: (key: symbol) =>
        key === REALTIME_SESSION_HANDLER
          ? { registerHost, releaseHost }
          : key === REALTIME_COMPANION_HANDLER
            ? { hostRegistered }
            : undefined,
    } as unknown as ModuleRef,
  );
  gateway.handleConnection({
    id: 'socket',
    data: { user: { id: 'owner', clientType: 'WEB', authSessionId: 'sid' } },
    join: (room: string) => {
      rooms.add(room);
    },
    leave: (room: string) => {
      rooms.delete(room);
    },
    on: (name: string, callback: Listener) =>
      listeners.set(name, [...(listeners.get(name) ?? []), callback]),
  } as unknown as Parameters<RealtimeGateway['handleConnection']>[0]);
  const emit = (event: string, payload?: unknown) => {
    const handler = listeners.get(event);
    if (!handler) throw new Error('missing handler: ' + event);
    return Promise.all(handler.map((callback) => callback(payload)));
  };
  return { registerHost, releaseHost, rooms, hostRegistered, emit };
}
it('regression: a pending, denied or failed host claim preserves the previous room', async () => {
  const { registerHost, rooms, hostRegistered, emit } = setup();
  await emit('session:host', { sessionId: previous });
  await vi.waitFor(() => expect(hostRegistered).toHaveBeenCalledTimes(1));
  const before = new Set(rooms);
  let decide: (approved: boolean) => void = () => {};
  registerHost.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        decide = resolve;
      }),
  );
  const pending = emit('session:host', { sessionId: requested });
  await vi.waitFor(() => expect(registerHost).toHaveBeenCalledTimes(2));
  expect(rooms).toEqual(before);
  decide(false);
  await pending;
  registerHost.mockRejectedValueOnce(new Error('registration declined'));
  await emit('session:host', { sessionId: requested });
  expect(rooms).toEqual(before);
  expect(hostRegistered).toHaveBeenCalledTimes(1);
  await emit('session:host', { sessionId: requested });
  expect(rooms.has('session:' + previous)).toBe(false);
  expect(rooms.has('session:' + requested)).toBe(true);
  expect(hostRegistered).toHaveBeenCalledTimes(2);
  expect(hostRegistered.mock.results.map((call) => call.value)).toEqual([true, true]);
});
it('disconnect releases an in-flight claim without joining a room or notifying companions', async () => {
  const { registerHost, releaseHost, rooms, hostRegistered, emit } = setup();
  let approve: () => void = () => {};
  registerHost.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        approve = () => resolve(true);
      }),
  );
  const pending = emit('session:host', { sessionId: requested });
  await vi.waitFor(() => expect(registerHost).toHaveBeenCalledOnce());
  const disconnect = emit('disconnect');
  expect(releaseHost).not.toHaveBeenCalled();
  approve();
  await Promise.all([pending, disconnect]);
  expect(releaseHost).toHaveBeenCalledWith('owner', 'socket');
  expect(rooms.has('session:' + requested)).toBe(false);
  expect(hostRegistered).not.toHaveBeenCalled();
});
