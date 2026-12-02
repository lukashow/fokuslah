import { randomUUID } from 'node:crypto';
import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { API_ENV, type ApiEnv } from '../../config/env';
import {
  REALTIME_SESSION_HANDLER,
  type RealtimeSessionHandler,
} from '../../infrastructure/realtime/realtime-session.handler';

/** Server-generated opaque binding identity only. Never include page, URL,
 * domain, account credential, raw challenge, prompt or device observations. */
export interface ScreenLossTicket {
  id?: string;
  userId: string;
  connectionId: string;
  sessionId?: string;
  at: Date;
}
export type SavedScreenLoss = ScreenLossTicket & { id: string };
export abstract class ScreenLossRecords {
  abstract save(loss: SavedScreenLoss): Promise<SavedScreenLoss>;
  abstract pending(userId: string): Promise<boolean>;
  abstract forOwner(userId: string): Promise<SavedScreenLoss[]>;
  abstract next(limit: number): Promise<SavedScreenLoss[]>;
  abstract done(loss: SavedScreenLoss): Promise<void>;
}

@Injectable()
export class ScreenLossRecovery implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(ScreenLossRecovery.name);
  private timer?: ReturnType<typeof setInterval>;
  private running = false;
  constructor(
    private readonly records: ScreenLossRecords,
    private readonly modules: ModuleRef,
    @Inject(API_ENV) private readonly env: ApiEnv,
  ) {}

  /** Await before allowing a new receipt or authorizing a session restart. */
  async record(input: ScreenLossTicket): Promise<void> {
    const loss = await this.records.save({ ...input, id: input.id ?? randomUUID() });
    await this.apply(loss);
  }
  pending(userId: string): Promise<boolean> {
    return this.records.pending(userId);
  }
  /** Call only outside an existing database transaction; applying a receipt
   * takes the session row lock. A committed pause precedes subsequent commands. */
  async applyOwner(userId: string): Promise<boolean> {
    const losses = await this.records.forOwner(userId);
    for (const loss of losses) await this.apply(loss);
    return losses.length > 0;
  }

  private async apply(loss: SavedScreenLoss): Promise<void> {
    const sessions = this.modules.get<RealtimeSessionHandler>(REALTIME_SESSION_HANDLER, {
      strict: false,
    });
    // Row lock + pause reason make simultaneous deliveries across replicas
    // idempotent; do not erase a ticket until the transaction has succeeded.
    await sessions.pauseForExtensionLoss(loss, loss.at);
    await this.records.done(loss);
  }
  async applyPending(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      for (const loss of await this.records.next(64)) {
        try {
          await this.apply(loss);
        } catch {
          this.logger.warn('Pending screen loss will be retried');
        }
      }
    } finally {
      this.running = false;
    }
  }
  onApplicationBootstrap() {
    if (!this.env.WORKERS_ENABLED || this.env.OPENAPI_GENERATE) return;
    const scan = () => {
      void this.applyPending().catch(() =>
        this.logger.warn('Screen loss recovery scan unavailable'),
      );
    };
    this.timer = setInterval(scan, 30_000);
    this.timer.unref();
    scan();
  }
  onApplicationShutdown() {
    if (this.timer) clearInterval(this.timer);
  }
}
