import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:https';
import { join } from 'node:path';

/** Locally serve all simulated sites, including HSTS domains. Never contact the real websites. */
export async function startSites(dir: string) {
  const key = join(dir, 'fixture.key'),
    cert = join(dir, 'fixture.crt');
  execFileSync(
    'openssl',
    [
      'req',
      '-x509',
      '-newkey',
      'rsa:2048',
      '-nodes',
      '-days',
      '1',
      '-subj',
      '/CN=localhost',
      '-keyout',
      key,
      '-out',
      cert,
    ],
    { stdio: 'ignore', windowsHide: true },
  );
  const server = createServer({ key: readFileSync(key), cert: readFileSync(cert) }, (_, res) => {
    res.writeHead(200, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' });
    res.end('Fokuslah local destination');
  });
  const listening = once(server, 'listening');
  server.listen(0, '127.0.0.1');
  await listening;
  const addr = server.address();
  if (!addr || typeof addr === 'string') throw new Error('No QA port');
  return {
    port: addr.port,
    close: () => {
      server.closeAllConnections();
      return new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve())),
      );
    },
  };
}
