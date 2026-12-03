import { createHash, randomUUID } from 'node:crypto';
import { Inject, Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { AI_SCREEN_TIMEOUT_MS } from '@fokuslah/shared';
import {
  SCREEN_INVALIDATIONS,
  type ScreenInvalidation,
} from '../../infrastructure/realtime/screen-invalidation';
import type Redis from 'ioredis';
import type { ExtensionPrivacy } from '@fokuslah/schemas';
import { REDIS } from '../../infrastructure/redis/redis.module';

export const pairKey = (challenge: string) => createHash('sha256').update(challenge).digest('hex');
export interface BoundBrowser {
  attachedAt?: number;
  id: string;
  host: string;
  webAuth: string;
  device: string;
  extensionAuth: string;
  source: string;
  sessionId?: string;
  generation: number;
  revision: number;
  readiness: 'MISSING' | ExtensionPrivacy['readiness'];
  privacy: ExtensionPrivacy['privacy'];
  live: boolean;
  shareSequence?: number;
  since: number;
}
export interface LossReceipt {
  id: string;
  userId: string;
  connectionId: string;
  sessionId?: string;
  at: number;
}
export interface OwnerBindings {
  revision: string;
  browserOnly?: { id: string; host: string; auth: string; sessionId?: string }[];
  pending: { host: string; auth: string; digest: string; expires: number }[];
  bindings: BoundBrowser[];
  losses?: LossReceipt[];
}
const blank = (): OwnerBindings => ({ revision: '', pending: [], bindings: [] });
const cas = `
local before = redis.call('GET',KEYS[1])
if (before or '') ~= ARGV[1] then return 0 end
if ARGV[4]=='1' then redis.call('SET',KEYS[1],ARGV[2])
else redis.call('SET',KEYS[1],ARGV[2],'EX',86400) end
for i=5,#ARGV do redis.call('PUBLISH',ARGV[3],ARGV[i]) end
return 1`;

/** Shared across API workers. Only opaque control metadata: NEVER domain, context,
 * visited URL, raw challenge, capture handle, image or prompt. No offline event queue.
 * Compare-and-swap serializes exclusive claims, releases and generation changes. */
@Injectable()
export class ScreenBindingStore implements OnApplicationShutdown {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}
  private subscription?: Redis;
  private ready?: Promise<unknown>;
  private readonly watchers = new Set<(msg?: ScreenInvalidation) => void>();
  async watch(owner: string, b: BoundBrowser) {
    if (!this.ready) {
      const sub = (this.subscription = this.redis.duplicate());
      const abortAll = () => {
        for (const watch of this.watchers) watch();
      };
      sub.on('error', abortAll);
      sub.on('close', abortAll);
      sub.on('message', (_channel: string, raw: string) => {
        try {
          const msg = JSON.parse(raw) as ScreenInvalidation;
          for (const watch of this.watchers) watch(msg);
        } catch {
          abortAll();
        }
      });
      this.ready = sub.subscribe(SCREEN_INVALIDATIONS).catch((err) => {
        this.ready = undefined;
        sub.disconnect();
        throw err;
      });
    }
    await this.ready;
    const abort = new AbortController();
    let enriched = false;
    const cancel = (msg?: ScreenInvalidation) => {
      if (
        !msg ||
        (msg[0] === owner &&
          (msg[1] === 'base' ||
            (msg[1] === 'enrichment' && enriched) ||
            (msg[1] === b.id && msg[2] === b.revision)))
      )
        abort.abort();
    };
    this.watchers.add(cancel);
    const release = () => {
      this.watchers.delete(cancel);
      clearTimeout(timer);
    };
    // Backstop for a caller that disappears; ordinary termination releases immediately.
    const timer = setTimeout(() => {
      abort.abort();
      release();
    }, AI_SCREEN_TIMEOUT_MS * 3);
    timer.unref();
    return {
      abort,
      release,
      enrich: () => {
        enriched = true;
      },
    };
  }
  onApplicationShutdown() {
    for (const watch of this.watchers) watch();
    this.watchers.clear();
    this.subscription?.disconnect();
  }

  private key(owner: string) {
    return 'fokuslah:screen:bindings:' + owner;
  }
  async read(owner: string): Promise<OwnerBindings> {
    const raw = await this.redis.get(this.key(owner));
    return raw ? (JSON.parse(raw) as OwnerBindings) : blank();
  }
  /** Nonblocking bounded scan of the same opaque journals used by disconnect
   * CAS. An independent API worker can recover even if the detecting node
   * vanished immediately after recording the receipt. Never reads page data.
   */
  private sweepCursor = '0';
  async losses(limit: number): Promise<LossReceipt[]> {
    const found: LossReceipt[] = [];
    for (let n = 0; n < 8 && found.length < limit; n++) {
      const [cursor, keys] = await this.redis.scan(
        this.sweepCursor,
        'MATCH',
        this.key('*'),
        'COUNT',
        64,
      );
      this.sweepCursor = cursor;
      if (keys.length)
        for (const raw of await this.redis.mget(...keys)) {
          if (raw) found.push(...((JSON.parse(raw) as OwnerBindings).losses ?? []));
        }
      if (cursor === '0') break;
    }
    return found.sort((a, b) => a.at - b.at).slice(0, limit);
  }
  async change<T>(owner: string, fn: (state: OwnerBindings) => T): Promise<T> {
    const key = this.key(owner);
    for (let i = 0; i < 12; i++) {
      const raw = await this.redis.get(key);
      const state = raw ? (JSON.parse(raw) as OwnerBindings) : blank();
      const result = fn(state);
      state.revision = randomUUID();
      const previous = raw ? (JSON.parse(raw) as OwnerBindings).bindings : [];
      const changed = previous.filter(
        (b) => !state.bindings.some((x) => x.id === b.id && x.revision === b.revision),
      );
      if (
        await this.redis.eval(
          cas,
          1,
          key,
          raw ?? '',
          JSON.stringify(state),
          SCREEN_INVALIDATIONS,
          state.losses?.length ? '1' : '0',
          ...changed.map((b) =>
            JSON.stringify([owner, b.id, b.revision] satisfies ScreenInvalidation),
          ),
        )
      )
        return result;
    }
    throw new Error('Screen binding changed concurrently');
  }
}
