import { BrowserOnlyLeaseReplySchema } from '@fokuslah/schemas';
import { BROWSER_ONLY_CONSENT_VERSION } from '@fokuslah/shared';
import type { WebSocketClient } from '@/lib/realtime';
import type { BindingScope, BindingSource, ScreenBinding } from './browser-binding';
import { unavailable } from './browser-binding';

/** One instance per authenticated realtime socket. CR-0024: only the
 * browser-only lease channel remains (`screen:fallback-lease`, `screen:release`,
 * `screen:track-request`); the extension-bound protocol is removed. A
 * reconnect is a new host connection. */
export class SocketBinding implements BindingSource {
  private owner = '';
  private connection = '';
  private sessionId?: string;
  private leaseId?: string;
  private status: ScreenBinding = unavailable;
  private epoch = 0;
  private pending?: { epoch: number; sessionId?: string; reply: Promise<boolean | undefined> };
  private readonly watchers = new Set<() => void>();
  private readonly views = new Set<symbol>();
  constructor(
    private readonly socket: WebSocketClient,
    private readonly currentOwner: () => string | undefined,
    private readonly liveShare: () => boolean,
  ) {}
  private same(scope: BindingScope) {
    return (
      this.socket.connected &&
      scope.connection === this.socket.id &&
      !!scope.owner &&
      scope.owner === this.currentOwner() &&
      scope.owner === this.owner &&
      this.connection === scope.connection
    );
  }
  read = (scope: BindingScope) =>
    this.same(scope) && scope.sessionId === this.sessionId ? this.status : unavailable;
  subscribe = (notify: () => void) => {
    this.watchers.add(notify);
    return () => {
      this.watchers.delete(notify);
    };
  };
  private publish(status: ScreenBinding) {
    this.status = status;
    this.watchers.forEach((f) => f());
  }
  reset = () => {
    this.epoch++;
    this.leaseId = undefined;
    this.owner = this.connection = '';
    this.sessionId = undefined;
    this.publish(unavailable);
  };
  requestFallback = (scope: BindingScope): Promise<boolean | undefined> => {
    if (!this.same(scope)) return Promise.resolve(undefined);
    const epoch = this.epoch;
    if (this.pending && this.pending.epoch === epoch && this.pending.sessionId === scope.sessionId)
      return this.pending.reply;
    const pending = { epoch, sessionId: scope.sessionId, reply: this.grant(scope, epoch) };
    this.pending = pending;
    void pending.reply.finally(() => {
      if (this.pending === pending) this.pending = undefined;
    });
    return pending.reply;
  };
  private async grant(scope: BindingScope, epoch: number) {
    try {
      const reply = BrowserOnlyLeaseReplySchema.safeParse(
        await this.socket.volatile.timeout(2500).emitWithAck('screen:fallback-lease', {
          consentVersion: BROWSER_ONLY_CONSENT_VERSION,
          sessionId: scope.sessionId,
        }),
      );
      if (!this.same(scope) || epoch !== this.epoch || scope.sessionId !== this.sessionId) {
        if (
          reply.success &&
          reply.data &&
          this.socket.connected &&
          this.socket.id === scope.connection &&
          this.currentOwner() === scope.owner
        )
          this.socket.volatile.emit('screen:release', { bindingId: reply.data.leaseId });
        return undefined;
      }
      if (!reply.success) return undefined;
      if (!reply.data) return false;
      this.publish({ ...unavailable, fallbackLease: reply.data.leaseId });
      this.leaseId = reply.data.leaseId;
      return true;
    } catch {
      return undefined;
    }
  }
  refresh = (scope: BindingScope) => {
    if (
      !this.socket.connected ||
      !scope.owner ||
      scope.owner !== this.currentOwner() ||
      scope.connection !== this.socket.id
    )
      return;
    if (!this.same(scope)) this.reset();
    this.owner = scope.owner;
    this.connection = scope.connection;
    this.sessionId = scope.sessionId;
    // The lease is bound to the host socket: a lost lease is re-requested by
    // the next setup gesture, not probed here.
  };
  watch = (scope: BindingScope) => {
    const view = Symbol();
    this.views.add(view);
    this.refresh(scope);
    return () => {
      this.views.delete(view);
      if (this.views.size) return;
      // A scope change (share token attaches, session transfer) runs this cleanup
      // and the re-watch in the same React commit: defer the reset to a microtask
      // so the transiently empty view set does not destroy a live lease.
      const epoch = this.epoch;
      queueMicrotask(() => {
        if (!this.views.size && epoch === this.epoch) this.reset();
      });
    };
  };
  release = (scope: BindingScope) => {
    if (!this.same(scope)) return;
    this.releaseBound();
  };
  releaseBound = () => {
    const id = this.leaseId ?? this.status.fallbackLease;
    if (id && this.socket.connected && this.socket.id === this.connection)
      this.socket.volatile.emit('screen:release', { bindingId: id });
    this.reset();
  };
  start() {
    // The API's lease recheck pings the host with `screen:track-request`; the
    // lease only stays valid while this socket is the live host and sharing.
    const attestTrack = (
      raw: unknown,
      reply: (result: { requestId: string; ok: true } | null) => void,
    ) => {
      if (typeof reply !== 'function') return;
      const req =
        typeof raw === 'object' && raw !== null && 'requestId' in raw
          ? (raw as { requestId?: unknown }).requestId
          : undefined;
      const ok =
        typeof req === 'string' &&
        this.same({ owner: this.owner, connection: this.connection }) &&
        this.liveShare();
      reply(ok ? { requestId: req, ok: true } : null);
    };
    const ended = (event: { sessionId: string }) => {
      if (this.sessionId && event.sessionId === this.sessionId) this.releaseBound();
    };
    const reset = this.reset;
    this.socket.on('screen:track-request', attestTrack);
    this.socket.on('disconnect', reset);
    this.socket.on('session:ended', ended);
    return () => {
      this.socket.off('screen:track-request', attestTrack);
      this.socket.off('disconnect', reset);
      this.socket.off('session:ended', ended);
      this.reset();
    };
  }
}
