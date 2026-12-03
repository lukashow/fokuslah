import { ScreenBinding, type ScreenLease } from '../screen-monitoring/screen-binding';
import { ScreenLossRecovery } from '../screen-monitoring/screen-loss-recovery';
import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import type {
  AdvanceFocusSessionInput,
  EndFocusSessionInput,
  FocusSessionListQuery,
  FocusSessionState,
  FocusSessionStateInput,
  SetSessionTasksInput,
  SessionEventPayload,
  SessionInsight,
  StartFocusSessionInput,
  UpsertDistractionEventsInput,
} from '@fokuslah/schemas';
import {
  CONSENT_VERSION,
  CLIENT_EVENT_FUTURE_SKEW_MS,
  SESSION_ABORT_RATIO,
  SESSION_EXTEND_OPTIONS_MINUTES,
  SESSION_HOST_LOST_SECONDS,
  SESSION_MAX_TASKS,
  normalizeRegistrableDomain,
  SessionTransitionError,
  transitionSession,
  type FocusSessionEventType,
  type SessionMetrics,
  type SessionState,
} from '@fokuslah/shared';
import { AppException } from '../../common/errors/app.exception';
import { Clock } from '../../common/clock/clock';
import { EnforcementStateService } from '../enforcement/enforcement-state.service';
import { RealtimeEmitter } from '../../infrastructure/realtime/realtime-emitter';
import { isUniqueViolation } from '../../infrastructure/database/unique-violation';
import { NotificationsService } from '../notifications/notifications.service';
import { AnalyticsStatsService } from '../analytics/analytics-stats.service';
import { UsersService } from '../users/users.service';
import { localDateIn } from '../users/users.rules';
import {
  FocusSessionsRepository,
  type FocusSessionRow,
  type SessionTx,
  type TaskRow,
} from './focus-sessions.repository';
import {
  activeTaskIds,
  buildMetrics,
  toDistractionEvent,
  toFocusSessionState,
  toListItem,
  toSessionState,
} from './focus-sessions.mapper';

const LATE_FLUSH_MS = 5 * 60 * 1000;

type TransitionExtras = {
  violationId?: string;
  minutes?: number;
};

@Injectable()
export class FocusSessionsService {
  private readonly logger = new Logger(FocusSessionsService.name);

  constructor(
    private readonly repository: FocusSessionsRepository,
    private readonly users: UsersService,
    private readonly notifications: NotificationsService,
    private readonly analytics: AnalyticsStatsService,
    private readonly realtime: RealtimeEmitter,
    private readonly clock: Clock,
    private readonly screenBinding: ScreenBinding,
    private readonly enforcement: EnforcementStateService,
    private readonly losses: ScreenLossRecovery,
  ) {}

  // ---------------------------------------------------------------------------
  // Start & queries
  // ---------------------------------------------------------------------------

  /** BR-SES-01/17/18, FR-SES-01/02: one ACTIVE session per user, validated setup. */
  async start(
    userId: string,
    input: StartFocusSessionInput,
    authSessionId?: string,
  ): Promise<FocusSessionStateInput> {
    const now = this.clock.now();
    const preferences = await this.repository.preferences(userId);
    if (!preferences) throw new AppException('UNAUTHENTICATED');

    const active = await this.repository.findActive(userId);
    if (active) throw new AppException('SESSION_ALREADY_ACTIVE', { sessionId: active.id });

    const taskIds = [...input.taskIds];
    let currentTaskId = input.currentTaskId ?? null;
    await this.validateMonitoring(userId, input);

    let taskBlockId: string | null = null;
    if (input.taskBlockId) {
      const block = await this.repository.taskBlockById(userId, input.taskBlockId);
      if (!block) throw new AppException('TASK_BLOCK_NOT_FOUND');
      // FR-SES-01: only a planned block whose task is selected can start a session.
      if (block.status !== 'PLANNED') throw new AppException('TASK_BLOCK_INVALID_STATUS');
      if (!taskIds.includes(block.taskId)) throw new AppException('SESSION_TASK_INVALID');
      taskBlockId = block.id;
      // BR-SES-18: the block's task is the default current task.
      currentTaskId = block.taskId;
    }
    await this.validateSelection(userId, taskIds, currentTaskId);

    const selectedTasks = await this.repository.availableTasks(userId, taskIds);
    const connectionId = input.connectionId ?? randomUUID();
    const focusSeconds = input.timerConfig.focusMinutes * 60;
    const localDate = localDateIn(preferences.timezone, now);
    let rollbackPin: (() => Promise<void>) | undefined;

    try {
      const row = await this.repository.transaction(async (tx) => {
        if (input.monitoringConfig.components.includes('SCREEN'))
          await this.repository.fenceScreenStart(userId, tx);
        const lease = input.monitoringConfig.components.includes('SCREEN')
          ? await this.acquireScreenLease(
              tx,
              userId,
              authSessionId,
              input.connectionId,
              undefined,
              'start',
              !!input.monitoringConfig.browserOnlyConsentVersion,
            )
          : undefined;
        const created = await this.repository.insertSession(tx, {
          userId,
          name: input.name,
          category: input.category,
          intendedActivity: input.intendedActivity ?? null,
          timerConfig: input.timerConfig,
          monitoringConfig: input.monitoringConfig,
          isMonitored: input.monitoringConfig.components.length > 0,
          calibrationProfileId: input.calibrationProfileId ?? null,
          currentTaskId,
          taskBlockId,
          status: 'ACTIVE',
          currentPhase: 'FOCUS',
          currentCycle: 1,
          runState: 'RUNNING',
          pauseReason: null,
          phaseStartedAt: now,
          phasePlannedSeconds: focusSeconds,
          phaseElapsedSeconds: 0,
          runStateChangedAt: now,
          hostConnectionId: connectionId,
          startedAt: now,
          endedAt: null,
          endReason: null,
          localDate,
        });
        if (taskBlockId) {
          await this.repository.linkTaskBlock(tx, userId, taskBlockId, created.id, now);
        }
        await this.repository.addSessionTasks(
          tx,
          created.id,
          selectedTasks.map((task) => ({ taskId: task.id, title: task.title })),
          now,
        );
        await this.repository.insertEvent(tx, created.id, 'STARTED', now, {
          taskIds,
          currentTaskId,
        });
        await this.repository.insertEvent(tx, created.id, 'PHASE_STARTED', now, {
          phase: 'FOCUS',
          cycle: 1,
        });
        rollbackPin = lease?.rollbackPin;
        await lease?.pinSession?.(created.id);
        await this.assertLeaseLive(lease);
        return created;
      });
      rollbackPin = undefined; // SQL committed: a subsequent notification error must not release the live pin.
      const state = await this.stateOf(row, connectionId);
      this.emitUpdated(userId, state, row.hostConnectionId);
      await this.enforcement.changed(userId);
      return state;
    } catch (error) {
      await rollbackPin?.();
      if (isUniqueViolation(error, 'focus_sessions_active_user_uq')) {
        const raced = await this.repository.findActive(userId);
        throw new AppException('SESSION_ALREADY_ACTIVE', raced ? { sessionId: raced.id } : {});
      }
      throw error;
    }
  }

  async active(userId: string, connectionId?: string): Promise<FocusSessionStateInput | null> {
    let row = await this.repository.findActive(userId);
    if (this.isLiveScreen(row) && (await this.losses.applyOwner(userId)))
      row = await this.repository.findActive(userId);
    if (!row) return null;
    return this.stateOf(row, connectionId);
  }

  async list(userId: string, query: FocusSessionListQuery) {
    const { rows, total } = await this.repository.listHistory(userId, query);
    return {
      items: rows.map(toListItem),
      page: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  }

  /** GET /focus-sessions/:id: live metrics for an active session (FR-SES-08). */
  async detail(userId: string, id: string, connectionId?: string) {
    let row = await this.requireSession(userId, id);
    if (this.isLiveScreen(row) && (await this.losses.applyOwner(userId)))
      row = await this.requireSession(userId, id);
    const [tasks, events, distractions] = await Promise.all([
      this.repository.sessionTasks(id),
      this.repository.events(id),
      this.repository.distractionsOf(id),
    ]);
    const now = this.clock.now();
    const metrics = row.metrics ?? buildMetrics(row, events, distractions, now);
    return {
      session: toFocusSessionState(row, tasks, metrics, { now, connectionId }),
      distractions: distractions.map(toDistractionEvent),
    };
  }

  /** GET /focus-sessions/:id/summary: metrics + goal progress + insights (FR-SES-09). */
  async summary(userId: string, id: string) {
    const row = await this.requireSession(userId, id);
    if (row.status === 'ACTIVE') throw new AppException('SESSION_NOT_ENDED');
    const [events, distractions] = await Promise.all([
      this.repository.events(id),
      this.repository.distractionsOf(id),
    ]);
    const now = this.clock.now();
    const metrics = row.metrics ?? buildMetrics(row, events, distractions, now);
    const [goals, tasksCompleted, tasksAdded] = await Promise.all([
      this.users.goalProgress(userId, row.localDate),
      this.repository.completedTasks(userId, row.startedAt, row.endedAt ?? now),
      this.repository.tasksCreatedInSession(userId, id),
    ]);
    return {
      sessionId: row.id,
      name: row.name,
      category: row.category,
      status: row.status,
      startedAt: row.startedAt,
      endedAt: row.endedAt,
      metrics,
      goals,
      insights: this.insights(distractions, metrics),
      tasksCompleted: tasksCompleted.map((task) => ({ taskId: task.id, title: task.title })),
      tasksAdded: tasksAdded.map((task) => ({ taskId: task.id, title: task.title })),
    };
  }

  // ---------------------------------------------------------------------------
  // Commands (BR-SES-02…12)
  // ---------------------------------------------------------------------------

  async pause(userId: string, id: string, connectionId?: string): Promise<FocusSessionStateInput> {
    const state = await this.simpleCommand(userId, id, { type: 'pause' }, connectionId, {
      closeViolations: 'SESSION_PAUSED',
    });
    await this.flushDeferredSafe(userId);
    return state;
  }

  async resume(
    userId: string,
    id: string,
    connectionId?: string,
    authSessionId?: string,
  ): Promise<FocusSessionStateInput> {
    const row = await this.requireSession(userId, id);
    await this.validateMonitoring(userId, {
      monitoringConfig: row.monitoringConfig,
      calibrationProfileId: row.calibrationProfileId ?? undefined,
    });
    return this.simpleCommand(userId, id, { type: 'resume' }, connectionId, { authSessionId });
  }

  async autoPause(
    userId: string,
    id: string,
    distractionEventId: string,
    connectionId?: string,
  ): Promise<FocusSessionStateInput> {
    const state = await this.simpleCommand(
      userId,
      id,
      { type: 'auto-pause', violationId: distractionEventId },
      connectionId,
      { hostOnly: true, violationId: distractionEventId },
    );
    await this.flushDeferredSafe(userId);
    return state;
  }

  async autoResume(
    userId: string,
    id: string,
    connectionId?: string,
    authSessionId?: string,
  ): Promise<FocusSessionStateInput> {
    return this.execute(userId, id, connectionId, async (tx, row) => {
      this.requireHost(row, connectionId);
      // BR-SES-05: auto-resume only while no violation is open.
      if ((await this.repository.countOpenViolations(tx, row.id)) > 0) {
        throw new AppException('SESSION_INVALID_TRANSITION');
      }
      const now = this.clock.now();
      const tasks = await this.repository.listSessionTasks(tx, row.id);
      const { next } = this.transition(row, tasks, { type: 'auto-resume' }, now);
      const lease = await this.confirmScreenRestart(tx, row, connectionId, authSessionId);
      const updated = await this.persistState(tx, userId, row, next, now);
      await this.appendEvents(tx, row.id, ['AUTO_RESUMED'], next, now, {});
      return { row: updated, lease };
    });
  }

  async extend(
    userId: string,
    id: string,
    minutes: 5 | 10 | 15,
    connectionId?: string,
    authSessionId?: string,
  ): Promise<FocusSessionStateInput> {
    return this.simpleCommand(userId, id, { type: 'extend', minutes }, connectionId, {
      minutes,
      authSessionId,
    });
  }

  async skipBreak(
    userId: string,
    id: string,
    connectionId?: string,
    authSessionId?: string,
  ): Promise<FocusSessionStateInput> {
    const state = await this.simpleCommand(userId, id, { type: 'skip-break' }, connectionId, {
      authSessionId,
      closeViolations: 'PHASE_ENDED',
    });
    await this.flushDeferredSafe(userId);
    return state;
  }

  /** BR-SES-08/11: host-only, due-gated; a stale expected pair is an idempotent no-op. */
  async advance(
    userId: string,
    id: string,
    input: AdvanceFocusSessionInput,
    authSessionId?: string,
  ): Promise<FocusSessionStateInput> {
    const state = await this.execute(userId, id, input.connectionId, async (tx, row) => {
      this.requireHost(row, input.connectionId);
      if (row.currentPhase !== input.expectedPhase || row.currentCycle !== input.expectedCycle) {
        return { row };
      }
      const now = this.clock.now();
      const tasks = await this.repository.listSessionTasks(tx, row.id);
      const { next } = this.transition(row, tasks, { type: 'advance' }, now);
      if (next.status !== 'ACTIVE') {
        const finished = await this.finalize(tx, userId, row, next, now);
        return { row: finished.row, ended: true, metrics: finished.metrics };
      }
      const lease =
        next.runState === 'RUNNING'
          ? await this.confirmScreenRestart(tx, row, input.connectionId, authSessionId)
          : undefined;
      await this.repository.closeOpenViolations(tx, row.id, now, 'PHASE_ENDED');
      const updated = await this.persistState(tx, userId, row, next, now);
      // BR-SES-11: a boundary pause starts later on resume, so record PAUSED now.
      const events: FocusSessionEventType[] =
        next.runState === 'PAUSED' ? ['PAUSED'] : ['PHASE_STARTED'];
      await this.appendEvents(tx, row.id, events, next, now, {});
      return { row: updated, lease };
    });
    await this.flushDeferredSafe(userId);
    return state;
  }

  async end(
    userId: string,
    id: string,
    input: EndFocusSessionInput,
    connectionId?: string,
  ): Promise<FocusSessionStateInput> {
    const state = await this.execute(userId, id, connectionId, async (tx, row) => {
      const now = this.clock.now();
      const tasks = await this.repository.listSessionTasks(tx, row.id);
      const { next } = this.transition(row, tasks, { type: 'end' }, now);
      const finished = await this.finalize(tx, userId, row, next, now, input.abortReasonText);
      return { row: finished.row, ended: true, metrics: finished.metrics };
    });
    await this.flushDeferredSafe(userId);
    return state;
  }

  /** UL-04: account deletion ends the session with the ACCOUNT_DELETED reason. */
  async endForDeletion(userId: string, id: string): Promise<FocusSessionStateInput> {
    const state = await this.execute(userId, id, undefined, async (tx, row) => {
      const now = this.clock.now();
      const tasks = await this.repository.listSessionTasks(tx, row.id);
      const { next } = this.transition(row, tasks, { type: 'end' }, now);
      const finished = await this.finalize(
        tx,
        userId,
        row,
        { ...next, endReason: 'ACCOUNT_DELETED' },
        now,
      );
      return { row: finished.row, ended: true, metrics: finished.metrics };
    });
    await this.flushDeferredSafe(userId);
    return state;
  }

  async claimHost(
    userId: string,
    id: string,
    connectionId: string,
  ): Promise<FocusSessionStateInput> {
    return this.execute(userId, id, connectionId, async (tx, row) => {
      const now = this.clock.now();
      const tasks = await this.repository.listSessionTasks(tx, row.id);
      const { next } = this.transition(row, tasks, { type: 'claim-host' }, now);
      const updated = await this.repository.updateSession(
        tx,
        userId,
        row.id,
        { hostConnectionId: connectionId, lastHeartbeatAt: now },
        now,
      );
      await this.appendEvents(tx, row.id, ['HOST_CHANGED'], next, now, {});
      return { row: updated };
    });
  }

  /** BR-SES-20a: replaces the selection inside the session row lock. */
  async setTasks(
    userId: string,
    id: string,
    input: SetSessionTasksInput,
    connectionId?: string,
  ): Promise<FocusSessionStateInput> {
    return this.execute(userId, id, connectionId, async (tx, row) => {
      await this.validateSelection(userId, input.taskIds, input.currentTaskId);
      const selected = await this.repository.findTasksByIds(tx, userId, input.taskIds);
      const now = this.clock.now();
      const tasks = await this.repository.listSessionTasks(tx, row.id);
      const { next } = this.transition(
        row,
        tasks,
        { type: 'set-tasks', taskIds: input.taskIds, currentTaskId: input.currentTaskId },
        now,
      );
      await this.repository.replaceSessionTasks(
        tx,
        row.id,
        selected.map((task) => ({ taskId: task.id, title: task.title })),
        now,
      );
      const updated = await this.repository.updateSession(
        tx,
        userId,
        row.id,
        { currentTaskId: input.currentTaskId },
        now,
      );
      const events: FocusSessionEventType[] = ['TASKS_CHANGED'];
      if (input.currentTaskId !== row.currentTaskId) events.push('CURRENT_TASK_CHANGED');
      await this.appendEvents(tx, row.id, events, next, now, {});
      return { row: updated };
    });
  }

  async setCurrentTask(
    userId: string,
    id: string,
    taskId: string,
    connectionId?: string,
  ): Promise<FocusSessionStateInput> {
    return this.execute(userId, id, connectionId, async (tx, row) => {
      const tasks = await this.repository.listSessionTasks(tx, row.id);
      const target = tasks.find((task) => task.taskId === taskId && task.removedAt === null);
      if (!target) {
        if (await this.repository.findTask(tx, userId, taskId)) {
          throw new AppException('SESSION_TASK_INVALID');
        }
        throw new AppException('TASK_NOT_FOUND');
      }
      const now = this.clock.now();
      const { next } = this.transition(row, tasks, { type: 'set-current-task', taskId }, now);
      const updated = await this.repository.updateSession(
        tx,
        userId,
        row.id,
        { currentTaskId: taskId },
        now,
      );
      await this.appendEvents(tx, row.id, ['CURRENT_TASK_CHANGED'], next, now, {});
      return { row: updated };
    });
  }

  // ---------------------------------------------------------------------------
  // Distractions (FR-SES-07, BR-GEN-02)
  // ---------------------------------------------------------------------------

  async upsertDistractions(
    userId: string,
    id: string,
    input: UpsertDistractionEventsInput,
  ): Promise<{ accepted: number; metrics: SessionMetrics }> {
    await this.recoverBeforeCommand(userId, id);
    const result = await this.locked(userId, id, async (tx, row) => {
      if (!row.endedAt) this.requireHost(row, input.connectionId);
      // FR-ENF-08: only the platform-gated enforcement endpoint may record an intercept.
      if (
        input.events.some(
          (event) =>
            event.kind === 'INTERCEPT' ||
            event.source === 'BLOCKED_SITE' ||
            event.source === 'BLOCKED_APP' ||
            (event.target != null &&
              (event.source === 'SCREEN_IRRELEVANT' ||
                (event.source === 'DISTRACTING_SITE' &&
                  normalizeRegistrableDomain(event.target) !== event.target))),
        )
      )
        throw new AppException('VALIDATION_FAILED');
      const now = this.clock.now();
      if (row.endedAt && now.getTime() - row.endedAt.getTime() > LATE_FLUSH_MS) {
        // FR-SES-07: the late-flush window closed; keep the persisted metrics.
        const metrics = row.metrics ?? (await this.computeFor(row, tx));
        return { accepted: 0, metrics, ended: true };
      }
      const events = input.events.map((event) => {
        const startedAt = this.clamp(row, new Date(event.startedAt), now);
        const clampedEnd = event.endedAt ? this.clamp(row, new Date(event.endedAt), now) : null;
        return {
          id: event.id,
          kind: event.kind,
          source: event.source,
          startedAt,
          endedAt: clampedEnd && clampedEnd < startedAt ? startedAt : clampedEnd,
          endReason: event.endReason ?? null,
          category: event.category ?? null,
          target: event.target ?? null,
          platform: event.platform ?? null,
        };
      });
      const fromScreen = (e: (typeof events)[number]) =>
        e.source === 'DISTRACTING_SITE' || e.source === 'SCREEN_IRRELEVANT';
      const floor =
        row.runState === 'PAUSED' && row.pauseReason === 'EXTENSION_DISCONNECTED'
          ? Infinity
          : events.some(fromScreen)
            ? await this.repository.screenEventFloor(tx, row.id)
            : -Infinity;
      const accepted = await this.repository.upsertDistractions(
        tx,
        userId,
        row.id,
        events.filter((e) => !fromScreen(e) || +e.startedAt >= floor),
      );
      if (row.endedAt) {
        const metrics = await this.recomputeFinished(tx, userId, row, now);
        return { accepted, metrics, ended: true };
      }
      const metrics = await this.computeFor(row, tx, now);
      return { accepted, metrics, ended: false };
    });
    if (result.ended) {
      const row = await this.repository.findById(userId, id);
      if (row) this.emitUpdated(userId, await this.stateOf(row), row.hostConnectionId);
      // A late flush can change productive time after the session end.
      await this.enforcement.changed(userId);
      await this.users.evaluateGoalAchievements(userId);
    }
    return { accepted: result.accepted, metrics: result.metrics };
  }

  // ---------------------------------------------------------------------------
  // Watchdog entry points (BR-SES-14…16)
  // ---------------------------------------------------------------------------

  /** AC-SCR-11: internal only. The presence authority must confirm the last
   * socket of this session's bound installation, and supply its server loss
   * time. A browser command, enforcement ack or arbitrary socket loss is not proof.
   */
  async pauseForExtensionLoss(
    binding: { id?: string; userId: string; sessionId?: string; connectionId: string },
    at: Date,
  ): Promise<void> {
    const { userId, sessionId, connectionId } = binding;
    const updated = await this.repository.transaction(async (tx) => {
      let id = sessionId;
      if (!id) {
        await this.repository.fenceScreenStart(userId, tx);
        id = (await this.repository.findActive(userId, tx))?.id;
      }
      if (!id) return;
      const row = await this.repository.lockSession(tx, userId, id);
      if (
        !row ||
        row.status !== 'ACTIVE' ||
        (row.hostConnectionId !== connectionId && !(sessionId && row.hostConnectionId === null)) ||
        !row.monitoringConfig.components.includes('SCREEN') ||
        row.runState === 'PAUSED' ||
        at < row.runStateChangedAt
      )
        return;
      if (binding.id && (await this.repository.hasPauseReceipt(tx, row.id, binding.id))) return;
      const tasks = await this.repository.listSessionTasks(tx, row.id);
      const { next } = this.transition(row, tasks, { type: 'extension-disconnected' }, at);
      const paused = await this.persistState(tx, userId, row, next, at);
      await this.repository.closeOpenViolations(tx, row.id, at, 'SESSION_PAUSED');
      // Reuse the receipt as the event primary key, not new product metadata.
      // A duplicate delivery after a same-millisecond resume cannot pause twice.
      await this.repository.insertEvent(
        tx,
        row.id,
        'PAUSED',
        at,
        { pauseReason: 'EXTENSION_DISCONNECTED' },
        binding.id,
      );
      return paused;
    });
    if (!updated) return;
    this.emitUpdated(userId, await this.stateOf(updated), updated.hostConnectionId);
    await this.enforcement.changed(userId);
    await this.flushDeferredSafe(userId);
  }

  /** BR-SES-14: pause HOST_LOST backdated to the last heartbeat. */
  async applyHostLost(userId: string, id: string, at: Date): Promise<void> {
    await this.recoverBeforeCommand(userId, id);
    const changed = await this.repository.transaction(async (tx) => {
      const row = await this.repository.lockSession(tx, userId, id);
      if (!row || row.status !== 'ACTIVE' || row.runState === 'PAUSED') return false;
      await this.assertNoPendingLoss(row);
      const elapsed =
        row.phaseElapsedSeconds +
        Math.max(0, (at.getTime() - row.runStateChangedAt.getTime()) / 1000);
      const phaseElapsedSeconds = Math.min(
        row.phasePlannedSeconds,
        Math.max(0, Math.floor(elapsed)),
      );
      const updated = await this.repository.updateSession(
        tx,
        userId,
        row.id,
        {
          runState: 'PAUSED',
          pauseReason: 'HOST_LOST',
          phaseElapsedSeconds,
          runStateChangedAt: at,
          hostConnectionId: null,
        },
        at,
      );
      await this.repository.closeOpenViolations(tx, row.id, at, 'SESSION_PAUSED');
      await this.repository.insertEvent(tx, row.id, 'PAUSED', at, { pauseReason: 'HOST_LOST' });
      return Boolean(updated);
    });
    if (!changed) return;
    await this.enforcement.changed(userId);
    await this.flushDeferredSafe(userId);
    const row = await this.repository.findById(userId, id);
    if (row) this.emitUpdated(userId, await this.stateOf(row), row.hostConnectionId);
    await this.notifications.notify({
      userId,
      type: 'SESSION_HOST_LOST',
      params: { sessionId: id },
    });
  }

  /** BR-SES-15/16: system end with `ABANDONED` (status by BR-SES-12 ratio). */
  async applyAbandoned(userId: string, id: string, now: Date): Promise<void> {
    await this.recoverBeforeCommand(userId, id);
    const finished = await this.repository.transaction(async (tx) => {
      const row = await this.repository.lockSession(tx, userId, id);
      if (!row || row.status !== 'ACTIVE') return undefined;
      await this.assertNoPendingLoss(row);
      const tasks = await this.repository.listSessionTasks(tx, row.id);
      const state = toSessionState(row, activeTaskIds(tasks));
      let next: SessionState;
      try {
        next = transitionSession(state, { type: 'end' }, now.getTime()).state;
      } catch {
        return undefined;
      }
      next = { ...next, endReason: 'ABANDONED' };
      return this.finalize(tx, userId, row, next, now);
    });
    if (!finished) return;
    await this.enforcement.changed(userId);
    await this.flushDeferredSafe(userId);
    this.emitEnded(userId, finished.row, finished.metrics);
    this.emitUpdated(userId, await this.stateOf(finished.row), finished.row.hostConnectionId);
    await this.users.evaluateGoalAchievements(userId);
    await this.notifications.notify({
      userId,
      type: 'SESSION_ABANDONED',
      params: { sessionId: id },
    });
  }

  // ---------------------------------------------------------------------------
  // Realtime host binding (FR-SES-05, BR-SES-13)
  // ---------------------------------------------------------------------------

  /**
   * `session:host`: registers the owner's socket as host. A live host is never
   * silently replaced (FR-SES-05/BR-SES-10); reload recovery works because the
   * previous socket's disconnect clears the binding (see `releaseHost`).
   */
  async registerHost(userId: string, connectionId: string, sessionId: string): Promise<boolean> {
    await this.recoverBeforeCommand(userId, sessionId);
    const result = await this.repository.transaction(async (tx) => {
      const current = await this.repository.lockSession(tx, userId, sessionId);
      if (!current || current.status !== 'ACTIVE') return undefined;
      await this.assertNoPendingLoss(current);
      const now = this.clock.now();
      const heartbeat = current.lastHeartbeatAt?.getTime() ?? 0;
      const liveHost =
        current.hostConnectionId !== null &&
        current.hostConnectionId !== connectionId &&
        now.getTime() - heartbeat < SESSION_HOST_LOST_SECONDS * 1000;
      if (liveHost) return undefined;
      const row = await this.repository.updateSession(
        tx,
        userId,
        current.id,
        { hostConnectionId: connectionId, lastHeartbeatAt: now },
        now,
      );
      if (current.hostConnectionId !== connectionId) {
        await this.repository.insertEvent(tx, current.id, 'HOST_CHANGED', now, {});
      }
      return row;
    });
    if (!result) return false;
    this.emitUpdated(userId, await this.stateOf(result, connectionId), result.hostConnectionId);
    return true;
  }

  /** Clears the host binding when its socket disconnects, enabling reload takeover. */
  async releaseHost(userId: string, connectionId: string): Promise<void> {
    await this.repository.transaction(async (tx) => {
      const rows = await this.repository.activeSessions();
      const row = rows.find(
        (session) => session.userId === userId && session.hostConnectionId === connectionId,
      );
      if (!row) return;
      await this.repository.updateSession(
        tx,
        userId,
        row.id,
        { hostConnectionId: null },
        this.clock.now(),
      );
    });
  }

  /** `session:heartbeat`: only the registered host refreshes liveness. */
  async heartbeat(userId: string, connectionId: string, sessionId: string): Promise<void> {
    await this.repository.transaction(async (tx) => {
      const row = await this.repository.lockSession(tx, userId, sessionId);
      if (!row || row.status !== 'ACTIVE' || row.hostConnectionId !== connectionId) return;
      await this.repository.updateSession(
        tx,
        userId,
        row.id,
        { lastHeartbeatAt: this.clock.now() },
        this.clock.now(),
      );
    });
  }

  // ---------------------------------------------------------------------------
  // Internals
  // ---------------------------------------------------------------------------

  private async simpleCommand(
    userId: string,
    id: string,
    command: Parameters<typeof transitionSession>[1],
    connectionId: string | undefined,
    options: {
      authSessionId?: string;
      hostOnly?: boolean;
      violationId?: string;
      minutes?: number;
      closeViolations?: 'SESSION_PAUSED' | 'PHASE_ENDED';
    } = {},
  ): Promise<FocusSessionStateInput> {
    return this.execute(userId, id, connectionId, async (tx, row) => {
      if (options.hostOnly) this.requireHost(row, connectionId);
      if (command.type === 'auto-pause') {
        const violation = await this.repository.findOpenViolation(
          tx,
          userId,
          row.id,
          command.violationId,
        );
        if (!violation) throw new AppException('SESSION_INVALID_TRANSITION');
      }
      const now = this.clock.now();
      const tasks = await this.repository.listSessionTasks(tx, row.id);
      const { next } = this.transition(row, tasks, command, now);
      let lease: ScreenLease | undefined;
      if (
        next.runState === 'RUNNING' &&
        (row.runState !== 'RUNNING' || next.currentPhase !== row.currentPhase)
      ) {
        lease = await this.confirmScreenRestart(tx, row, connectionId, options.authSessionId);
      }
      if (options.closeViolations) {
        await this.repository.closeOpenViolations(tx, row.id, now, options.closeViolations);
      }
      const updated = await this.persistState(tx, userId, row, next, now);
      const events = this.eventsFor(command);
      // BR-SES-03: resuming a PHASE_BOUNDARY pause starts the pending phase.
      if (command.type === 'resume' && row.pauseReason === 'PHASE_BOUNDARY') {
        events.push('PHASE_STARTED');
      }
      await this.appendEvents(tx, row.id, events, next, now, {
        violationId: options.violationId,
        minutes: options.minutes,
      });
      return { row: updated, lease };
    });
  }

  private async locked<T>(
    userId: string,
    id: string,
    run: (tx: SessionTx, row: FocusSessionRow) => Promise<T>,
  ): Promise<T> {
    return this.repository.transaction(async (tx) => {
      const row = await this.repository.lockSession(tx, userId, id);
      if (!row) throw new AppException('SESSION_NOT_FOUND');
      const result = await run(tx, row);
      await this.assertNoPendingLoss(row);
      return result;
    });
  }

  private transition(
    row: FocusSessionRow,
    tasks: Awaited<ReturnType<FocusSessionsRepository['listSessionTasks']>>,
    command: Parameters<typeof transitionSession>[1],
    now: Date,
  ): { next: SessionState } {
    const state = toSessionState(row, activeTaskIds(tasks));
    try {
      return { next: transitionSession(state, command, now.getTime()).state };
    } catch (error) {
      if (error instanceof SessionTransitionError) throw new AppException(error.code);
      throw error;
    }
  }

  private async persistState(
    tx: SessionTx,
    userId: string,
    row: FocusSessionRow,
    state: SessionState,
    now: Date,
  ): Promise<FocusSessionRow> {
    return this.repository.updateSession(
      tx,
      userId,
      row.id,
      {
        status: state.status,
        currentPhase: state.currentPhase,
        currentCycle: state.currentCycle,
        runState: state.runState,
        pauseReason: state.pauseReason,
        phaseStartedAt: new Date(state.phaseStartedAt),
        phasePlannedSeconds: state.phasePlannedSeconds,
        phaseElapsedSeconds: state.phaseElapsedSeconds,
        runStateChangedAt: new Date(state.runStateChangedAt),
        endReason: state.endReason,
        currentTaskId: state.currentTaskId,
      },
      now,
    );
  }

  private eventsFor(command: Parameters<typeof transitionSession>[1]): FocusSessionEventType[] {
    switch (command.type) {
      case 'pause':
        return ['PAUSED'];
      case 'resume':
        return ['RESUMED'];
      case 'auto-pause':
        return ['AUTO_PAUSED'];
      case 'auto-resume':
        return ['AUTO_RESUMED'];
      case 'extend':
        return ['PHASE_EXTENDED'];
      case 'skip-break':
        return ['BREAK_SKIPPED', 'PHASE_STARTED'];
      default:
        return [];
    }
  }

  private async appendEvents(
    tx: SessionTx,
    sessionId: string,
    types: FocusSessionEventType[],
    state: SessionState,
    at: Date,
    extras: TransitionExtras,
  ): Promise<void> {
    for (const type of types) {
      const payload = this.payloadFor(type, state, extras);
      if (payload) await this.repository.insertEvent(tx, sessionId, type, at, payload);
    }
  }

  private payloadFor(
    type: FocusSessionEventType,
    state: SessionState,
    extras: TransitionExtras,
  ): SessionEventPayload | undefined {
    switch (type) {
      case 'PAUSED':
        return { pauseReason: state.pauseReason ?? 'USER' };
      case 'RESUMED':
      case 'AUTO_RESUMED':
      case 'BREAK_SKIPPED':
      case 'HOST_CHANGED':
        return {};
      case 'AUTO_PAUSED':
        return extras.violationId ? { violationId: extras.violationId } : undefined;
      case 'PHASE_STARTED':
        return { phase: state.currentPhase, cycle: state.currentCycle };
      case 'PHASE_EXTENDED':
        return extras.minutes !== undefined &&
          (SESSION_EXTEND_OPTIONS_MINUTES as readonly number[]).includes(extras.minutes)
          ? { minutes: extras.minutes as 5 | 10 | 15 }
          : undefined;
      case 'TASKS_CHANGED':
        return { taskIds: state.taskIds, currentTaskId: state.currentTaskId };
      case 'CURRENT_TASK_CHANGED':
        return { currentTaskId: state.currentTaskId };
      case 'ENDED':
        return { endReason: state.endReason ?? 'USER_STOPPED' };
      case 'STARTED':
        // `start` writes STARTED explicitly because it also carries the selection.
        return undefined;
      default:
        return undefined;
    }
  }

  /**
   * BR-SES-12 / BR-SES-22: closes open violations, persists metrics, attributes
   * per-task time, marks the started block DONE and recomputes the daily stat.
   */
  private async finalize(
    tx: SessionTx,
    userId: string,
    row: FocusSessionRow,
    state: SessionState,
    now: Date,
    abortReasonText?: string,
  ): Promise<{ row: FocusSessionRow; metrics: SessionMetrics }> {
    await this.repository.closeOpenViolations(tx, row.id, now, 'SESSION_ENDED');
    await this.repository.insertEvent(tx, row.id, 'ENDED', now, {
      endReason: state.endReason ?? 'USER_STOPPED',
    });
    const [events, distractions] = await Promise.all([
      this.repository.listEvents(tx, row.id),
      this.repository.listDistractions(tx, row.id),
    ]);
    const ended: FocusSessionRow = { ...row, endedAt: now };
    const metrics = buildMetrics(ended, events, distractions, now);
    const updated = await this.repository.updateSession(
      tx,
      userId,
      row.id,
      {
        // BR-SES-12: the completion ratio uses real focus time, so the persisted
        // status follows the computed metrics (extensions and breaks included).
        status:
          state.endReason === 'PLANNED_CYCLES_DONE'
            ? state.status
            : metrics.plannedFocusSeconds > 0 &&
                metrics.focusSeconds / metrics.plannedFocusSeconds >= SESSION_ABORT_RATIO
              ? 'COMPLETED'
              : 'ABORTED',
        runState: state.runState,
        pauseReason: state.pauseReason,
        endedAt: now,
        endReason: state.endReason,
        abortReasonText: abortReasonText ?? null,
        phaseElapsedSeconds: state.phaseElapsedSeconds,
        runStateChangedAt: now,
        metrics,
      },
      now,
    );
    await this.repository.setSessionTaskMetrics(tx, row.id, metrics.perTask, now);
    await this.repository.incrementTaskProductiveSeconds(
      tx,
      userId,
      metrics.perTask.map((entry) => ({
        taskId: entry.taskId,
        seconds: entry.productiveSeconds,
      })),
      now,
    );
    if (state.status === 'COMPLETED' && row.taskBlockId) {
      await this.repository.markTaskBlockDone(tx, userId, row.taskBlockId, now);
      // FR-CAL-08: other calendar clients refetch the day the block belongs to.
      this.realtime.toUser(userId, 'calendar:updated', {
        from: row.localDate,
        to: row.localDate,
        reason: 'STATUS',
      });
    }
    await this.analytics.recompute(userId, row.localDate, now, tx);
    return { row: updated, metrics };
  }

  /** Late distraction flush: recompute persisted metrics and keep attribution in sync. */
  private async recomputeFinished(
    tx: SessionTx,
    userId: string,
    row: FocusSessionRow,
    now: Date,
  ): Promise<SessionMetrics> {
    const previous = row.metrics;
    const [events, distractions] = await Promise.all([
      this.repository.listEvents(tx, row.id),
      this.repository.listDistractions(tx, row.id),
    ]);
    const metrics = buildMetrics(row, events, distractions, now);
    await this.repository.updateSession(tx, userId, row.id, { metrics }, now);
    await this.repository.setSessionTaskMetrics(tx, row.id, metrics.perTask, now);
    if (previous) {
      const before = new Map(
        previous.perTask.map((entry) => [entry.taskId, entry.productiveSeconds]),
      );
      await this.repository.incrementTaskProductiveSeconds(
        tx,
        userId,
        metrics.perTask.map((entry) => ({
          taskId: entry.taskId,
          seconds: entry.productiveSeconds - (before.get(entry.taskId) ?? 0),
        })),
        now,
      );
    }
    await this.analytics.recompute(userId, row.localDate, now, tx);
    return metrics;
  }

  /** Runs a command under the session row lock, then emits and evaluates goals
   * only after the transaction committed (standards/backend.md §1.5). */
  private async execute(
    userId: string,
    id: string,
    connectionId: string | undefined,
    run: (
      tx: SessionTx,
      row: FocusSessionRow,
    ) => Promise<{
      row: FocusSessionRow;
      lease?: ScreenLease;
      ended?: boolean;
      metrics?: SessionMetrics;
    }>,
  ): Promise<FocusSessionStateInput> {
    await this.recoverBeforeCommand(userId, id);
    const result = await this.repository.transaction(async (tx) => {
      const row = await this.repository.lockSession(tx, userId, id);
      if (!row) throw new AppException('SESSION_NOT_FOUND');
      const command = await run(tx, row);
      await this.assertLeaseLive(command.lease);
      await this.assertNoPendingLoss(row);
      const next = command.row;
      const enforcementChanged =
        row.status !== next.status ||
        row.currentPhase !== next.currentPhase ||
        row.currentCycle !== next.currentCycle ||
        row.runState !== next.runState ||
        row.pauseReason !== next.pauseReason;
      return { ...command, enforcementChanged };
    });
    const state = await this.stateOf(result.row, connectionId);
    if (result.enforcementChanged) await this.enforcement.changed(userId);
    if (result.ended) {
      this.emitEnded(userId, result.row, result.metrics ?? state.liveMetrics);
      await this.users.evaluateGoalAchievements(userId);
    }
    this.emitUpdated(userId, state, result.row.hostConnectionId);
    return state;
  }

  private emitUpdated(
    userId: string,
    state: FocusSessionStateInput,
    hostConnectionId: string | null,
  ): void {
    // FR-SES-05/FR-SES-11: `isHost` is relative to the receiving connection, so
    // each socket gets its own payload instead of a blanket `false`.
    this.realtime.toUserConnections(
      userId,
      'session:updated',
      (connectionId) =>
        ({
          ...state,
          isHost: connectionId === hostConnectionId,
        }) as unknown as FocusSessionState,
    );
  }

  private emitEnded(userId: string, row: FocusSessionRow, metrics: SessionMetrics): void {
    if (row.status !== 'COMPLETED' && row.status !== 'ABORTED') return;
    this.realtime.toUser(userId, 'session:ended', {
      sessionId: row.id,
      status: row.status,
      metrics,
    });
  }

  private async stateOf(
    row: FocusSessionRow,
    connectionId?: string,
  ): Promise<FocusSessionStateInput> {
    const [tasks, events, distractions] = await Promise.all([
      this.repository.sessionTasks(row.id),
      this.repository.events(row.id),
      this.repository.distractionsOf(row.id),
    ]);
    const now = this.clock.now();
    const metrics = row.metrics ?? buildMetrics(row, events, distractions, now);
    return toFocusSessionState(row, tasks, metrics, { now, connectionId });
  }

  private async computeFor(
    row: FocusSessionRow,
    tx: SessionTx,
    now: Date = this.clock.now(),
  ): Promise<SessionMetrics> {
    const [events, distractions] = await Promise.all([
      this.repository.listEvents(tx, row.id),
      this.repository.listDistractions(tx, row.id),
    ]);
    return buildMetrics(row, events, distractions, now);
  }

  private async requireSession(userId: string, id: string): Promise<FocusSessionRow> {
    const row = await this.repository.findById(userId, id);
    if (!row) throw new AppException('SESSION_NOT_FOUND');
    return row;
  }

  private isLiveScreen(row: FocusSessionRow | undefined): boolean {
    return row?.status === 'ACTIVE' && row.monitoringConfig.components.includes('SCREEN');
  }
  private async recoverBeforeCommand(userId: string, id: string): Promise<void> {
    if (this.isLiveScreen(await this.repository.findById(userId, id)))
      await this.losses.applyOwner(userId);
  }
  // The loss detector may have written a receipt after recovery and before the
  // row lock. Roll this command back; never apply recovery recursively under a lock.
  private async assertNoPendingLoss(row: FocusSessionRow): Promise<void> {
    if (this.isLiveScreen(row) && (await this.losses.pending(row.userId)))
      throw new AppException('SCREEN_EXTENSION_NOT_READY');
  }

  private requireHost(row: FocusSessionRow, connectionId: string | undefined): void {
    // FR-SES-05: only the socket registered as host may advance or auto-pause.
    if (!connectionId || row.hostConnectionId !== connectionId) {
      throw new AppException('SESSION_NOT_HOST');
    }
  }

  /** BR-SES-18: owned, not DRAFT/DONE, ≤5, current task required and selected. */
  private async validateSelection(
    userId: string,
    taskIds: string[],
    currentTaskId: string | null,
  ): Promise<void> {
    if (taskIds.length > SESSION_MAX_TASKS) throw new AppException('SESSION_TASK_LIMIT');
    if (new Set(taskIds).size !== taskIds.length) throw new AppException('SESSION_TASK_INVALID');
    if (taskIds.length > 0 && (!currentTaskId || !taskIds.includes(currentTaskId))) {
      throw new AppException('SESSION_TASK_INVALID');
    }
    if (taskIds.length === 0 && currentTaskId !== null) {
      throw new AppException('SESSION_TASK_INVALID');
    }
    if (taskIds.length === 0) return;
    const tasks = await this.repository.availableTasks(userId, taskIds);
    if (tasks.length !== taskIds.length) throw new AppException('TASK_NOT_FOUND');
    for (const task of tasks) this.assertSelectable(task);
  }

  private assertSelectable(task: TaskRow): void {
    if (task.status === 'DRAFT' || task.status === 'DONE') {
      throw new AppException('SESSION_TASK_INVALID');
    }
  }

  private async assertLeaseLive(lease?: ScreenLease) {
    if (lease && ((lease.recheck && !(await lease.recheck())) || lease.signal.aborted))
      throw new AppException('SCREEN_EXTENSION_NOT_READY');
  }

  private async acquireScreenLease(
    tx: SessionTx,
    userId: string,
    authSessionId: string | undefined,
    connectionId: string | undefined,
    sessionId: string | undefined,
    purpose: 'start' | 'resume',
    browserOnly = false,
  ) {
    // Serialize consent writes with the commit. A readiness/share generation can still
    // be revoked while async state/event writes run: return its live signal to the committer.
    const prefs = await this.repository.preferences(userId, tx);
    if (!prefs?.screenConsentAt || prefs.screenConsentVersion !== CONSENT_VERSION)
      throw new AppException('MONITORING_CONSENT_REQUIRED');
    if (browserOnly)
      return this.screenBinding.requireBrowserOnly(userId, authSessionId, connectionId, sessionId);
    return this.screenBinding.require(userId, authSessionId, connectionId, sessionId, purpose);
  }

  private async confirmScreenRestart(
    tx: SessionTx,
    row: FocusSessionRow,
    connectionId?: string,
    authSessionId?: string,
  ) {
    if (!row.monitoringConfig.components.includes('SCREEN')) return;
    this.requireHost(row, connectionId);
    return this.acquireScreenLease(
      tx,
      row.userId,
      authSessionId,
      connectionId,
      row.id,
      'resume',
      !!row.monitoringConfig.browserOnlyConsentVersion,
    );
  }

  /** BR-MON-14/15: consent for selected components and an owned calibration profile. */
  private async validateMonitoring(
    userId: string,
    input: Pick<StartFocusSessionInput, 'monitoringConfig' | 'calibrationProfileId'>,
  ): Promise<void> {
    const components = input.monitoringConfig.components;
    const preferences = await this.repository.preferences(userId);
    if (!preferences) throw new AppException('UNAUTHENTICATED');
    const camera = components.some(
      (component) => component === 'FACE' || component === 'GAZE' || component === 'HAND',
    );
    if (camera && !preferences.monitoringConsentAt) {
      throw new AppException('MONITORING_CONSENT_REQUIRED');
    }
    if (
      components.includes('SCREEN') &&
      (!preferences.screenConsentAt || preferences.screenConsentVersion !== CONSENT_VERSION)
    ) {
      throw new AppException('MONITORING_CONSENT_REQUIRED');
    }
    const phoneHand =
      components.length === 1 &&
      components[0] === 'HAND' &&
      input.monitoringConfig.handSource === 'PHONE_CAMERA';
    if (camera && !phoneHand && !input.calibrationProfileId) {
      throw new AppException('CALIBRATION_REQUIRED');
    }
    if (input.calibrationProfileId) {
      const owned = await this.repository.ownsCalibrationProfile(
        userId,
        input.calibrationProfileId,
      );
      if (!owned) throw new AppException('CALIBRATION_REQUIRED');
    }
  }

  /** BR-GEN-02: clamp client timestamps to the session window. */
  private clamp(row: FocusSessionRow, value: Date, now: Date): Date {
    const lower = row.startedAt.getTime();
    const upper = Math.min(
      now.getTime() + CLIENT_EVENT_FUTURE_SKEW_MS,
      row.endedAt?.getTime() ?? Number.MAX_SAFE_INTEGER,
    );
    return new Date(Math.min(Math.max(value.getTime(), lower), upper));
  }

  private insights(
    distractions: Awaited<ReturnType<FocusSessionsRepository['listDistractions']>>,
    metrics: SessionMetrics,
  ): SessionInsight[] {
    const violations = distractions.filter((event) => event.kind === 'VIOLATION');
    if (violations.length === 0) return [];
    const bySource = new Map<string, number>();
    for (const event of violations) {
      bySource.set(event.source, (bySource.get(event.source) ?? 0) + 1);
    }
    const top = [...bySource.entries()].sort((a, b) => b[1] - a[1])[0];
    if (!top) return [];
    const insights: SessionInsight[] = [
      {
        code: 'TOP_DISTRACTION_SOURCE',
        params: { source: top[0], count: top[1], seconds: metrics.violationSeconds },
        severity: 'INFO',
      },
    ];
    if (top[0] === 'PHONE_IN_HAND') {
      insights.push({ code: 'SUGGEST_PHONE_AWAY', params: {}, severity: 'SUGGESTION' });
    }
    return insights;
  }

  private async flushDeferredSafe(userId: string): Promise<void> {
    try {
      await this.notifications.flushDeferredWhenFocusEnds(userId);
    } catch (error) {
      // NR-09: a push/Redis failure never rolls back or fails the session command.
      this.logger.warn(`Deferred notification flush failed: ${String(error)}`);
    }
  }
}
