import {
  Inject,
  Injectable,
  Logger,
  Optional,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { Worker } from 'bullmq';
import type Redis from 'ioredis';
import { AppException } from '../../common/errors/app.exception';
import { Clock } from '../../common/clock/clock';
import { API_ENV, type ApiEnv } from '../../config/env';
import { REDIS } from '../../infrastructure/redis/redis.module';
import {
  ENFORCEMENT_ACK_HANDLER,
  type EnforcementAckHandler,
} from '../../infrastructure/realtime/enforcement-ack.handler';
import { EnforcementStateService } from './enforcement-state.service';
import { EnforcementVersions } from './enforcement-versions';
import { EnforcementStateReader } from './enforcement-state.reader';
import { MAINTENANCE } from './enforcement-refresh.queue';

type MaintenanceJobData = { owner?: string; sessionId?: string; version?: number };

@Injectable()
export class EnforcementRefreshWorker implements OnApplicationBootstrap, OnApplicationShutdown {
  private worker?: Worker;
  private readonly logger = new Logger(EnforcementRefreshWorker.name);
  constructor(
    @Inject(API_ENV) private readonly env: ApiEnv,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly states: EnforcementStateService,
    private readonly versions: EnforcementVersions,
    private readonly reader: EnforcementStateReader,
    private readonly clock: Clock,
    @Optional() private readonly moduleRef?: ModuleRef,
  ) {}
  onApplicationBootstrap() {
    if (
      (!this.env.FEATURE_BROWSER_ENFORCEMENT && !this.env.FEATURE_ENFORCEMENT) ||
      !this.env.WORKERS_ENABLED ||
      this.env.OPENAPI_GENERATE
    )
      return;
    this.worker = new Worker<MaintenanceJobData>(
      MAINTENANCE,
      async (job) => {
        if (job.name === 'enforcement-refresh') await this.reconcile();
        else if (job.name === 'enforcement-deadline' && job.data.owner)
          await this.deadline(job.data.owner);
        else if (
          job.name === 'enforcement-ack-timeout' &&
          job.data.owner &&
          job.data.sessionId &&
          typeof job.data.version === 'number'
        ) {
          await this.ackTimeout(job.data.owner, job.data.sessionId, job.data.version);
        }
      },
      {
        connection: {
          ...this.redis.options,
          maxRetriesPerRequest: null,
          commandTimeout: undefined,
        },
      },
    );
    this.worker.on('error', () => this.logger.warn('Enforcement maintenance unavailable'));
  }
  async ackTimeout(owner: string, sessionId: string, version: number) {
    try {
      const ackHandler = this.moduleRef?.get<
        EnforcementAckHandler & {
          handleAckTimeout?: (userId: string, sid: string, ver: number) => Promise<void>;
        }
      >(ENFORCEMENT_ACK_HANDLER, { strict: false });
      await ackHandler?.handleAckTimeout?.(owner, sessionId, version);
    } catch {
      this.logger.warn('Android lockdown ack-timeout handler failed');
    }
  }
  async deadline(owner: string) {
    const lease = await this.versions.read(owner);
    if (!lease) await this.versions.removeMissing(owner);
    else if (lease.due > 0 && lease.due <= +this.clock.now()) await this.recover(owner);
  }
  /** Also reconcile owners with active or configured enforcement after an interrupted post-commit hook/Redis restart.
   * The maintenance inventory contains only IDs; calculations always read by owner. */
  async reconcile() {
    const page = 100;
    // Walk due entries from the end: processing an owner can remove it from this index.
    for (let end = await this.versions.dueCount(this.clock.now()); end > 0; end -= page) {
      for (const owner of await this.versions.due(
        this.clock.now(),
        Math.max(0, end - page),
        Math.min(page, end),
      ))
        await this.deadline(owner);
    }
    let after: string | undefined;
    for (;;) {
      const owners = await this.reader.configuredOwners(
        after,
        page,
        this.env.FEATURE_BROWSER_ENFORCEMENT,
      );
      for (const owner of owners) await this.recover(owner);
      if (owners.length < page) break;
      after = owners.at(-1);
    }
  }
  private async recover(owner: string) {
    try {
      await this.states.get(owner);
    } catch (error) {
      if (error instanceof AppException && error.code === 'NOT_FOUND')
        await this.versions.forget(owner);
      else throw error;
    }
  }
  async onApplicationShutdown() {
    await this.worker?.close();
  }
}
