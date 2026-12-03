import {
  BrowserOnlyLeaseReplySchema,
  ScreenStatusSchema,
  ExtensionActiveTabSchema,
  ScreenLiveRequestSchema,
  ScreenReadinessRequestSchema,
} from '@fokuslah/schemas';
import { BROWSER_ONLY_CONSENT_VERSION } from '@fokuslah/shared';
import type { WebSocketClient } from '@/lib/realtime';
import type { BindingScope, BindingSource, ScreenBinding } from './browser-binding';
import { unavailable } from './browser-binding';
import { exposeHostChallenge, isChallengeRoute } from './host-challenge';

type DomainListener = Parameters<NonNullable<BindingSource['subscribeTab']>>[1];
/** One instance per authenticated realtime socket. Never use the socket.io sendBuffer for
 * presence, challenges, or tab evidence. A reconnect is a new host connection. */
export class SocketBinding implements BindingSource {
  private owner = '';
  private connection = '';
  private sessionId?: string;
  private bindingId?: string;
  private pending?: () => void;
  private challenge?: string;
  private status: ScreenBinding = unavailable;
  private sentLive?: boolean;
  private shareSequence = 0;
  private retryShare?: ReturnType<typeof setTimeout>;
  private epoch = 0;
  private probe?: { wake?: () => void };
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
    this.probe?.wake?.();
    this.probe = undefined;
    clearTimeout(this.retryShare);
    this.pending?.();
    this.bindingId = this.sentLive = undefined;
    this.owner = this.connection = '';
    this.sessionId = undefined;
    this.publish(unavailable);
  };
  syncShare = () => {
    if (!this.bindingId || !this.same({ owner: this.owner, connection: this.connection })) return;
    const live = this.liveShare();
    if (this.sentLive !== live) {
      clearTimeout(this.retryShare);
      const sequence = ++this.shareSequence,
        bindingId = this.bindingId;
      this.sentLive = live;
      const failed = () => {
        if (
          sequence !== this.shareSequence ||
          bindingId !== this.bindingId ||
          !this.same({ owner: this.owner, connection: this.connection })
        )
          return;
        this.sentLive = undefined;
        this.retryShare = setTimeout(this.syncShare, 500);
      };
      void this.socket.volatile
        .timeout(2500)
        .emitWithAck('screen:share', { bindingId, live, sequence })
        .then((ok) => {
          if (ok !== true) failed();
        })
        .catch(failed);
    }
  };
  confirmSample = async (
    scope: BindingScope,
    generation: number,
    signal: AbortSignal,
    tabAt?: string,
  ) => {
    const id = this.bindingId,
      epoch = this.epoch;
    const current = () => {
      const state = this.read(scope);
      return (
        !signal.aborted &&
        this.epoch === epoch &&
        !!scope.sessionId &&
        !!id &&
        this.bindingId === id &&
        state.generation === generation &&
        state.readiness === 'READY' &&
        state.privacy === 'ELIGIBLE' &&
        this.liveShare()
      );
    };
    if (!scope.sessionId || !id || !current()) return false;
    // The API probes one installation at a time. A simultaneous frame and tab decision each
    // need their own fresh witness. Allow one waiter, never a replay queue across reconnect.
    const previous = this.probe;
    if (previous) {
      if (previous.wake) return false;
      await new Promise<void>((resolve) => {
        previous.wake = resolve;
      });
      if (!current() || this.probe) return false;
    }
    const active: { wake?: () => void } = {};
    this.probe = active;
    try {
      const reply: unknown = await this.socket.volatile.timeout(2500).emitWithAck('screen:sample', {
        bindingId: id,
        sessionId: scope.sessionId,
        generation,
        ...(tabAt ? { tabAt } : {}),
      });
      return reply === true && current();
    } catch {
      return false;
    } finally {
      if (this.probe === active) this.probe = undefined;
      active.wake?.();
    }
  };
  requestFallback = async (scope: BindingScope) => {
    if (!this.same(scope) || this.bindingId || this.status.readiness !== 'MISSING') return false;
    const epoch = this.epoch;
    try {
      const reply = BrowserOnlyLeaseReplySchema.safeParse(
        await this.socket.volatile.timeout(2500).emitWithAck('screen:fallback-lease', {
          consentVersion: BROWSER_ONLY_CONSENT_VERSION,
          sessionId: scope.sessionId,
        }),
      );
      if (!reply.success || !reply.data) return false;
      if (
        !this.same(scope) ||
        epoch !== this.epoch ||
        scope.sessionId !== this.sessionId ||
        this.bindingId
      ) {
        if (
          this.socket.connected &&
          this.socket.id === scope.connection &&
          this.currentOwner() === scope.owner
        )
          this.socket.volatile.emit('screen:release', { bindingId: reply.data.leaseId });
        return false;
      }
      this.pending?.();
      this.publish({ ...unavailable, fallbackLease: reply.data.leaseId });
      return true;
    } catch {
      return false;
    }
  };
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
    const changedSession = this.sessionId !== scope.sessionId;
    this.sessionId = scope.sessionId;
    if (changedSession && this.bindingId) {
      this.publish({ ...this.status, privacy: 'UNKNOWN' });
      this.socket.volatile.emit('screen:refresh', { bindingId: this.bindingId });
    }
    if (
      this.status.fallbackLease ||
      this.pending ||
      this.status.readiness === 'READY' ||
      !isChallengeRoute(scope.sessionId)
    )
      return;
    const challenge = crypto.randomUUID();
    const route = location.href;
    let remove: (() => void) | undefined;
    this.challenge = challenge;
    this.publish({ ...this.status, probing: true });
    const timer = window.setTimeout(() => {
      this.pending?.();
    }, 30_000);
    this.pending = () => {
      window.clearTimeout(timer);
      remove?.();
      this.pending = undefined;
      this.challenge = undefined;
      this.publish({ ...this.status, probing: false });
    };
    void this.socket.volatile
      .timeout(2500)
      .emitWithAck('screen:pair', { challenge })
      .then((ok) => {
        if (this.challenge !== challenge) return;
        if (
          ok !== true ||
          !this.same(scope) ||
          this.sessionId !== scope.sessionId ||
          location.href !== route
        ) {
          this.pending?.();
          return;
        }
        remove = exposeHostChallenge(challenge, scope.sessionId);
        if (!remove) this.pending?.();
      })
      .catch(() => {
        if (this.challenge === challenge) this.pending?.();
      });
  };
  watch = (scope: BindingScope) => {
    const view = Symbol();
    this.views.add(view);
    this.refresh(scope);
    return () => {
      this.views.delete(view);
      if (!this.views.size) this.pending?.();
    };
  };
  release = (scope: BindingScope) => {
    if (!this.same(scope)) return;
    this.releaseBound();
  };
  releaseBound = () => {
    const id = this.bindingId ?? this.status.fallbackLease;
    if (id && this.socket.connected && this.socket.id === this.connection)
      this.socket.volatile.emit('screen:release', { bindingId: id });
    this.reset();
  };
  subscribeTab = (scope: BindingScope, receive: DomainListener) => {
    const relay = (raw: unknown) => {
      const state = this.read(scope);
      if (!scope.sessionId || state.readiness !== 'READY' || state.privacy !== 'ELIGIBLE') return;
      const parsed = ExtensionActiveTabSchema.safeParse(raw);
      if (parsed.success && parsed.data.sessionId === scope.sessionId)
        receive({
          domain: parsed.data.domain,
          at: Date.parse(parsed.data.at),
          generation: state.generation,
        });
    };
    this.socket.on('extension:active-tab', relay);
    return () => {
      this.socket.off('extension:active-tab', relay);
    };
  };
  onSurfaceRequest = (
    scope: BindingScope,
    prove: (requestId: string) => Promise<string | null>,
  ) => {
    let active = true;
    const request = async (
      raw: unknown,
      reply: (result: { requestId: string; proof: string } | null) => void,
    ) => {
      if (typeof reply !== 'function') return;
      const input = ScreenLiveRequestSchema.safeParse(raw);
      if (!input.success) {
        reply(null);
        return;
      }
      const { bindingId, generation, requestId, sessionId } = input.data;
      const current = () => {
        const s = this.read(scope);
        return (
          active &&
          this.bindingId === bindingId &&
          scope.sessionId === sessionId &&
          s.generation === generation &&
          s.readiness === 'READY' &&
          s.privacy === 'ELIGIBLE' &&
          this.liveShare()
        );
      };
      const proof = current() ? await prove(requestId).catch(() => null) : null;
      // An ack from a previous socket must never enter the reconnection buffer.
      if (this.same(scope)) reply(proof && current() ? { requestId, proof } : null);
    };
    this.socket.on('screen:surface-request', request);
    return () => {
      active = false;
      this.socket.off('screen:surface-request', request);
    };
  };
  start() {
    const attestTrack = (
      raw: unknown,
      reply: (result: { requestId: string; ok: true } | null) => void,
    ) => {
      if (typeof reply !== 'function') return;
      const req = ScreenReadinessRequestSchema.safeParse(raw);
      const same = this.same({ owner: this.owner, connection: this.connection });
      reply(
        req.success &&
          same &&
          (req.data.bindingId === this.bindingId ||
            req.data.bindingId === this.status.fallbackLease) &&
          this.liveShare()
          ? { requestId: req.data.requestId, ok: true }
          : null,
      );
    };
    this.socket.on('screen:track-request', attestTrack);
    const refreshState = () => {
      if (this.bindingId && this.same({ owner: this.owner, connection: this.connection }))
        this.socket.volatile.emit('screen:refresh', { bindingId: this.bindingId });
    };
    const ended = (event: { sessionId: string }) => {
      if (this.sessionId && event.sessionId === this.sessionId) this.releaseBound();
    };
    const receive = (raw: unknown) => {
      if (!this.same({ owner: this.owner, connection: this.connection })) return;
      const parsed = ScreenStatusSchema.safeParse(raw);
      if (!parsed.success) {
        this.reset();
        return;
      }
      const { bindingId, readiness, privacy, generation } = parsed.data;
      if (
        parsed.data.challenge !== undefined
          ? parsed.data.challenge !== this.challenge
          : !this.bindingId || this.bindingId !== bindingId
      )
        return;
      if (this.bindingId && bindingId === this.bindingId && generation < this.status.generation)
        return;
      if (!bindingId && readiness === 'READY') return;
      this.pending?.();
      if (bindingId !== this.bindingId || readiness !== 'READY') this.sentLive = undefined;
      this.bindingId = bindingId ?? undefined;
      this.publish({
        ...(bindingId ? { bindingId } : {}),
        generation,
        readiness,
        privacy: readiness === 'READY' ? privacy : 'UNKNOWN',
      });
      this.syncShare();
    };
    this.socket.on('screen:status', receive);
    this.socket.on('disconnect', this.reset);
    this.socket.on('session:updated', refreshState);
    this.socket.on('user:updated', refreshState);
    this.socket.on('session:ended', ended);
    return () => {
      this.socket.off('screen:status', receive);
      this.socket.off('screen:track-request', attestTrack);
      this.socket.off('disconnect', this.reset);
      this.socket.off('session:updated', refreshState);
      this.socket.off('user:updated', refreshState);
      this.socket.off('session:ended', ended);
      this.reset();
    };
  }
}
