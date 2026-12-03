import type { ModuleRef } from '@nestjs/core';
import type { Socket } from 'socket.io';
import { describe, expect, it, vi } from 'vitest';
import { bindEnforcementAck, type AckPrincipal } from './enforcement-ack.handler';

const id = '68795627-dc49-4a5b-a97f-69dbe54cf031';
const ext: AckPrincipal = { id, authSessionId: id, clientType: 'EXTENSION' };
const ack = { deviceId: id, applied: true, version: 1 };
function client(user = ext, enabled = true) {
  let listener: ((raw: unknown) => Promise<void>) | undefined;
  let now = 0;
  const on = vi.fn((_name: string, receive: typeof listener) => {
    listener = receive;
  });
  const acknowledge = vi.fn().mockResolvedValue(undefined);
  bindEnforcementAck(
    { on } as unknown as Socket,
    user,
    { get: () => ({ acknowledge }) } as unknown as ModuleRef,
    { FEATURE_BROWSER_ENFORCEMENT: enabled },
    () => now,
  );
  return {
    on,
    acknowledge,
    send: (raw: unknown) => listener?.(raw),
    advance: () => {
      now += 1000;
    },
  };
}
describe('inbound browser enforcement acknowledgments', () => {
  it('installs no listener when disabled or for a non-extension principal', () => {
    expect(client(ext, false).on).not.toHaveBeenCalled();
    for (const clientType of ['ANDROID', 'WEB', 'CAMERA_COMPANION'] as const)
      expect(client({ ...ext, clientType }).on).not.toHaveBeenCalled();
  });
  it('charges malformed attempts to the same socket window, but not to another socket', async () => {
    const one = client(),
      two = client();
    await one.send({ privateText: 'invalid' });
    // CR-0021: authenticated sockets get 2x the inbound ack budget (5 -> 10/s).
    for (let i = 0; i < 10; i++) await one.send(ack);
    expect(one.acknowledge).toHaveBeenCalledTimes(9);
    await two.send(ack);
    expect(two.acknowledge).toHaveBeenCalledWith(ext, ack);
    one.advance();
    await one.send(ack);
    expect(one.acknowledge).toHaveBeenCalledTimes(10);
  });
});
