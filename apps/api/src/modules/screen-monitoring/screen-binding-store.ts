import { randomUUID } from 'node:crypto';
import { Inject, Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { REDIS } from '../../infrastructure/redis/redis.module';
import type Redis from 'ioredis';

export interface BrowserOnlyLease {
  id: string;
  host: string;
  auth: string;
  sessionId?: string;
}
export interface OwnerBindings {
  revision: string;
  browserOnly?: BrowserOnlyLease[];
}
const blank = (): OwnerBindings => ({ revision: '', browserOnly: [] });
const cas = `
local before = redis.call('GET',KEYS[1])
if (before or '') ~= ARGV[1] then return 0 end
redis.call('SET',KEYS[1],ARGV[2],'EX',86400)
return 1`;

/** Shared across API workers. Only opaque control metadata: NEVER domain, context,
 * visited URL, raw challenge, capture handle, image or prompt. No offline event queue.
 * Compare-and-swap serializes exclusive lease claims and releases. (CR-0024: browser-only
 * leases only; the extension-bound state machine, watchers and loss journal are removed.) */
@Injectable()
export class ScreenBindingStore implements OnApplicationShutdown {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}
  private subscription?: Redis;
  onApplicationShutdown() {
    this.subscription?.disconnect();
  }
  private key(owner: string) {
    return 'fokuslah:screen:bindings:' + owner;
  }
  async read(owner: string): Promise<OwnerBindings> {
    const raw = await this.redis.get(this.key(owner));
    return raw ? (JSON.parse(raw) as OwnerBindings) : blank();
  }
  async change<T>(owner: string, fn: (state: OwnerBindings) => T): Promise<T> {
    const key = this.key(owner);
    for (let i = 0; i < 12; i++) {
      const raw = await this.redis.get(key);
      const state = raw ? (JSON.parse(raw) as OwnerBindings) : blank();
      const result = fn(state);
      state.revision = randomUUID();
      if (
        await this.redis.eval(cas, 1, key, raw ?? '', JSON.stringify(state))
      )
        return result;
    }
    throw new Error('Screen binding changed concurrently');
  }
}
