import { describe, expect, it, vi } from 'vitest';
import { ScreenBinding } from './screen-binding';
import type { BoundBrowser } from './screen-binding-store';
import type { ScreenPairing } from './screen-pairing';

const owner = 'a',
  host = 'host',
  session = 'session';
const input = { userId: owner, connectionId: host, authSessionId: 'web', sessionId: session };
const proof = 'a'.repeat(64),
  context = { domain: 'github.com', routeTemplate: '/explore', pageType: 'discovery' };
function fixture() {
  const row: BoundBrowser = {
    id: '65264cf8-51bd-4de5-954c-1ac4d5cbd8bc',
    host,
    webAuth: 'web',
    source: 'extension',
    device: 'device',
    extensionAuth: 'other-auth',
    revision: 1,
    generation: 2,
    readiness: 'READY',
    privacy: 'ELIGIBLE',
    live: true,
    since: 0,
    sessionId: session,
  };
  const privacy = vi.fn().mockResolvedValue(true);
  const consent = vi.fn().mockResolvedValue(true);
  const reply = vi.fn(async (_id: string, event: string, r: { requestId: string }) => ({
    requestId: r.requestId,
    proof,
    ...(event === 'screen:context-request' ? { context } : {}),
  }));
  const pair = {
    store: {
      read: async () => ({ bindings: [row] }),
      watch: async () => ({ abort: new AbortController(), release: vi.fn(), enrich: vi.fn() }),
    },
    time: { now: () => new Date(0) },
    devices: { findBoundBrowser: async () => ({ id: row.device }) },
    access: { enrichmentAllowed: consent },
    sample: privacy,
    io: { hasScreenSocket: async () => true, screenReply: reply },
  };
  return {
    row,
    privacy,
    consent,
    reply,
    gate: new ScreenBinding(pair as unknown as ScreenPairing),
  };
}
describe('private live SCREEN leases', () => {
  it('rejects wrong owner socket credentials, missing live share, stale generation and exclusion', async () => {
    const { gate, row, privacy } = fixture();
    expect(await gate.acquire({ ...input, authSessionId: 'other-auth' }, 'upload')).toBeNull();
    const lease = await gate.acquire(input, 'upload');
    row.revision++;
    expect(await lease?.recheck?.()).toBe(false);
    expect(lease?.signal.aborted).toBe(true);
    row.privacy = 'EXCLUDED';
    expect(await gate.acquire(input, 'upload')).toBeNull();
    row.live = false;
    expect(await gate.acquire(input, 'resume')).toBeNull();
    expect(privacy).toHaveBeenCalled();
  });
  it('missing live privacy acknowledgement forbids the base upload even if prior status was positive', async () => {
    const { gate, privacy } = fixture();
    privacy.mockResolvedValue(false);
    expect(await gate.acquire(input, 'upload')).toBeNull();
  });
  it('requires two independent responses and never replays a successful projection', async () => {
    const { gate, reply } = fixture();
    const lease = await gate.acquire(input, 'upload');
    expect(await lease?.contextForCheck?.()).toEqual(context);
    expect(await lease?.contextForCheck?.()).toBeNull();
    expect(reply).toHaveBeenCalledTimes(2);
  });
  it('does not even request tab context without separate consent; ambiguous proof omits it', async () => {
    const { gate, consent, reply } = fixture();
    consent.mockResolvedValue(false);
    expect(await (await gate.acquire(input, 'upload'))?.contextForCheck?.()).toBeNull();
    expect(reply).not.toHaveBeenCalled();
    consent.mockResolvedValue(true);
    reply.mockImplementationOnce(async (_id, _ev, r) => ({
      requestId: r.requestId,
      proof: 'f'.repeat(64),
    }));
    expect(await (await gate.acquire(input, 'upload'))?.contextForCheck?.()).toBeNull();
  });
});
