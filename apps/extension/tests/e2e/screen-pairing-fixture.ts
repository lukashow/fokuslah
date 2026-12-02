import { expect, type BrowserContext } from '@playwright/test';
import { io } from 'socket.io-client';
import { ScreenStatusSchema, type ScreenStatus } from '@fokuslah/schemas';
import { randomUUID } from 'node:crypto';

/** The foreground page is delivered by Playwright at the configured first-party origin.
 * Identity, host socket, extension worker, readiness and browser tab changes are real. */
export async function verifyScreenPair(ctx: BrowserContext, token: string) {
  const origin = 'http://127.0.0.1:3373',
    challenge = randomUUID(),
    status: ScreenStatus[] = [];
  const host = io('http://127.0.0.1:4373', {
    auth: { token, clientType: 'WEB' },
    extraHeaders: { Origin: origin },
    transports: ['websocket'],
    autoConnect: false,
    forceNew: true,
  });
  const page = await ctx.newPage();
  await page.route(origin + '/**', (r) =>
    r.fulfill({ contentType: 'text/html', body: '<main>Local focus fixture</main>' }),
  );
  host.on('screen:status', (raw: unknown) => {
    status.push(ScreenStatusSchema.parse(raw));
  });
  try {
    host.connect();
    await expect.poll(() => host.connected).toBe(true);
    await host.timeout(5000).emitWithAck('screen:pair', { challenge });
    await page.bringToFront();
    await page.goto(origin + '/en/focus#fk-screen=' + challenge);
    await expect
      .poll(
        () =>
          status.some((s) => s.readiness === 'READY' && !!s.bindingId && s.privacy === 'ELIGIBLE'),
        { timeout: 12000 },
      )
      .toBe(true);
    const other = await ctx.newPage();
    try {
      await other.route('https://github.com/**', (r) =>
        r.fulfill({ contentType: 'text/html', body: '<main>Private fixture</main>' }),
      );
      await other.bringToFront();
      await other.goto('https://github.com/login?token=qa-secret');
      await expect.poll(() => status.at(-1)?.privacy).toBe('EXCLUDED');
      // Owner-visible status is always identity-free, including before start and on sensitive tabs.
      expect(JSON.stringify(status)).not.toMatch(/github|qa-secret|login|\btitle\b/);
      await other.goto('https://github.com/explore');
      await expect.poll(() => status.at(-1)?.privacy).toBe('ELIGIBLE');
    } finally {
      await other.close();
    }
  } finally {
    host.disconnect();
    await page.close();
  }
}
