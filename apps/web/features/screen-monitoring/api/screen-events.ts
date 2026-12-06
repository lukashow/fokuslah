import type { UpsertDistractionEventInput } from '@fokuslah/schemas';
import type { DistractionSource } from '@fokuslah/shared';
import type { EngineOutput } from '@/features/attention-monitoring/engine/types';
import { api } from '@/lib/api-client';
import { ScreenEventBuffer } from './screen-event-buffer';

const SCREEN_SOURCES: ReadonlySet<DistractionSource> = new Set([
  'SCREEN_IRRELEVANT',
  'DISTRACTING_SITE',
]);

/** Only event metadata crosses this boundary. A technical stop never becomes a recovery/resume. */
export class ScreenEvents {
  private events = new Map<string, UpsertDistractionEventInput>();
  private queue: Promise<void> = Promise.resolve();
  private readonly buffer: ScreenEventBuffer;
  private pendingAction?: { type: 'pause' | 'resume'; id: string; current: () => boolean };
  private pausedFor?: string;
  constructor(
    private readonly id: string,
    private readonly connectionId: string | undefined,
    private readonly onFailure: () => void,
    private readonly changed: () => void,
    private readonly live: () => boolean,
    private readonly ownerMatches: () => boolean,
    private readonly sources: ReadonlySet<DistractionSource> = SCREEN_SOURCES,
  ) {
    this.buffer = new ScreenEventBuffer(
      async (events) => {
        const r = await api.POST('/focus-sessions/{id}/distractions', {
          params: { path: { id: this.id } },
          body: { events, ...(this.connectionId ? { connectionId: this.connectionId } : {}) },
        });
        if (r.error) throw r.error;
      },
      ownerMatches,
      onFailure,
      async (rows) => {
        await this.reconcile(rows);
        changed();
      },
    );
  }
  finish() {
    this.pendingAction = undefined;
    return this.queue.then(() => this.buffer.finish());
  }
  private async reconcile(rows: UpsertDistractionEventInput[]) {
    const action = this.pendingAction;
    if (!action) return;
    if (!action.current() || !this.live() || !this.ownerMatches()) {
      this.pendingAction = undefined;
      return;
    }
    const row = rows.find((r) => r.id === action.id);
    if (!row) return;
    const params = { path: { id: this.id } };
    if (action.type === 'pause' && !row.endedAt && this.events.has(row.id)) {
      this.pendingAction = undefined;
      const r = await api.POST('/focus-sessions/{id}/auto-pause', {
        params,
        body: {
          distractionEventId: row.id,
          ...(this.connectionId ? { connectionId: this.connectionId } : {}),
        },
      });
      if (r.error) throw r.error;
      this.pausedFor = row.id;
    } else if (
      action.type === 'resume' &&
      row.endedAt &&
      this.pausedFor !== undefined &&
      !this.events.size
    ) {
      this.pendingAction = undefined;
      this.pausedFor = undefined;
      const r = await api.POST('/focus-sessions/{id}/auto-resume', {
        params,
        body: { ...(this.connectionId ? { connectionId: this.connectionId } : {}) },
      });
      if (r.error) throw r.error;
    }
  }
  deliver(
    outputs: EngineOutput[],
    category?: UpsertDistractionEventInput['category'],
    generationCurrent: () => boolean = this.live,
    tabCurrent: () => boolean = generationCurrent,
  ) {
    const rows: UpsertDistractionEventInput[] = [];
    let pause: string | undefined,
      recovered: string | undefined,
      resume = false;
    for (const o of outputs) {
      if (o.type === 'VIOLATION_STARTED' && this.sources.has(o.event.source)) {
        const row: UpsertDistractionEventInput = {
          id: o.event.id,
          kind: o.event.kind,
          source: o.event.source,
          startedAt: new Date(o.event.startedAt).toISOString(),
          platform: 'WEB',
          category: o.event.source === 'SCREEN_IRRELEVANT' ? (category ?? null) : null,
        };
        this.events.set(row.id, row);
        if (this.pendingAction?.type === 'resume') this.pendingAction = undefined;
        rows.push(row);
      } else if (o.type === 'VIOLATION_ENDED') {
        const row = this.events.get(o.id);
        if (!row) continue;
        this.events.delete(o.id);
        if (this.pendingAction?.id === o.id) this.pendingAction = undefined;
        rows.push({ ...row, endedAt: new Date(o.endedAt).toISOString(), endReason: o.endReason });
        if (o.endReason === 'RECOVERED' || o.endReason === 'ACKNOWLEDGED') recovered = o.id;
        else if (this.pausedFor === o.id) this.pausedFor = undefined;
      } else if (o.type === 'REQUEST_AUTO_PAUSE') pause = o.distractionEventId;
      else if (o.type === 'REQUEST_AUTO_RESUME') resume = true;
    }
    if (!rows.length && !pause && !(resume && recovered)) return this.queue;
    const guard = (id: string) =>
      rows.find((row) => row.id === id)?.source === 'DISTRACTING_SITE'
        ? tabCurrent
        : generationCurrent;
    if (pause) this.pendingAction = { type: 'pause', id: pause, current: guard(pause) };
    else if (resume && recovered)
      this.pendingAction = { type: 'resume', id: recovered, current: guard(recovered) };
    this.queue = this.queue
      .then(async () => {
        if (!this.ownerMatches()) return;
        if (rows.length) await this.buffer.add(rows);
      })
      .catch(this.onFailure);
    return this.queue;
  }
}
