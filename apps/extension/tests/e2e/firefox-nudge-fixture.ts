import { once } from 'node:events';
import { createConnection, createServer } from 'node:net';

/** Mozilla's temporary add-on installer (the same DevTools actor used by web-ext).
 * Only the disposable Playwright profile listens, on loopback, for the life of this test.
 * No actor evaluation, remote address, production extension or end-user profile. */
export async function fixturePort() {
  const probe = createServer();
  probe.listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const address = probe.address();
  if (!address || typeof address === 'string') throw new Error('Expected a loopback test port');
  await new Promise<void>((ok, fail) => probe.close((e) => (e ? fail(e) : ok())));
  return address.port;
}
export async function installFirefoxNudgeFixture(port: number, path: string) {
  const client = createConnection({ host: '127.0.0.1', port });
  client.setTimeout(8000, () =>
    client.destroy(new Error('Firefox temporary add-on install timed out')),
  );
  try {
    const iterator = client[Symbol.asyncIterator]();
    let buf = Buffer.alloc(0);
    async function read(): Promise<Record<string, unknown>> {
      while (true) {
        const colon = buf.indexOf(58);
        if (colon !== -1) {
          const size = Number(buf.subarray(0, colon).toString('ascii'));
          if (!Number.isSafeInteger(size) || size < 1 || size > 1048576)
            throw new Error('Invalid Firefox packet');
          if (buf.length > colon + size) {
            const payload = JSON.parse(buf.subarray(colon + 1, colon + size + 1).toString('utf8'));
            buf = buf.subarray(colon + size + 1);
            return payload;
          }
        }
        const chunk = await iterator.next();
        if (chunk.done) throw new Error('Firefox installer closed');
        buf = Buffer.concat([buf, chunk.value]);
      }
    }
    const send = (packet: object) => {
      const body = JSON.stringify(packet);
      client.write(Buffer.byteLength(body) + ':' + body);
    };
    const hello = await read();
    if (hello.from !== 'root' || hello.applicationType !== 'browser')
      throw new Error('Expected isolated Firefox DevTools root');
    send({ to: 'root', type: 'getRoot' });
    const root = await read();
    if (typeof root.addonsActor !== 'string')
      throw new Error('Firefox temporary add-on installer unavailable');
    send({
      to: root.addonsActor,
      type: 'installTemporaryAddon',
      addonPath: path,
      openDevTools: false,
    });
    const reply = await read();
    if (
      typeof reply.addon !== 'object' ||
      !reply.addon ||
      !('id' in reply.addon) ||
      reply.addon.id !== 'nudge-qa@fokuslah.test'
    ) {
      throw new Error(
        'Firefox rejected isolated nudge fixture: ' + String(reply.error ?? 'unexpected response'),
      );
    }
  } finally {
    client.destroy();
  }
}
