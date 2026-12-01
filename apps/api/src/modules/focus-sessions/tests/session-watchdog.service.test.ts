import { describe, expect, it, vi } from 'vitest';
import { FakeClock } from '../../../common/clock/clock';
import { parseEnv } from '../../../config/env';
import type { FocusSessionsRepository, FocusSessionRow } from '../focus-sessions.repository';
import type { FocusSessionsService } from '../focus-sessions.service';
import { SessionWatchdogService } from '../session-watchdog.service';

const env = parseEnv({
  DATABASE_URL: 'postgresql://localhost/fokuslah_test',
  REDIS_URL: 'redis://localhost/15',
  JWT_ACCESS_SECRET: 'w'.repeat(32),
  WORKERS_ENABLED: 'false',
});

const start = new Date('2026-12-01T08:00:00.000Z');

function row(overrides: Partial<FocusSessionRow> = {}): FocusSessionRow {
  return {
    id: '00000000-0000-4000-8000-000000000001',
    userId: '00000000-0000-4000-8000-000000000002',
    name: 'Study',
    category: 'STUDY',
    intendedActivity: 'Read',
    timerConfig: {
      preset: 'CLASSIC',
      focusMinutes: 25,
      shortBreakMinutes: 5,
      longBreakMinutes: 15,
      cyclesBeforeLongBreak: 4,
      plannedCycles: 4,
      autoStartBreaks: true,
      autoStartFocus: false,
    },
    monitoringConfig: {
      components: [],
      handSource: 'WEBCAM',
      violationGraceSeconds: 10,
      autoPauseOnViolation: true,
      handIdleThresholdSeconds: 120,
      screenHeartbeatSeconds: 60,
      alertTypes: ['SOUND'],
    },
    isMonitored: false,
    calibrationProfileId: null,
    currentTaskId: null,
    taskBlockId: null,
    status: 'ACTIVE',
    currentPhase: 'FOCUS',
    currentCycle: 1,
    runState: 'RUNNING',
    pauseReason: null,
    phaseStartedAt: start,
    phasePlannedSeconds: 1500,
    phaseElapsedSeconds: 0,
    runStateChangedAt: start,
    hostConnectionId: 'socket-1',
    lastHeartbeatAt: start,
    startedAt: start,
    endedAt: null,
    endReason: null,
    abortReasonText: null,
    metrics: null,
    localDate: '2026-12-01',
    hadOverride: false,
    createdAt: start,
    updatedAt: start,
    ...overrides,
  };
}

function watchdog(rows: FocusSessionRow[], now: Date) {
  const repository = { activeSessions: vi.fn().mockResolvedValue(rows) };
  const sessions = {
    applyHostLost: vi.fn().mockResolvedValue(undefined),
    applyAbandoned: vi.fn().mockResolvedValue(undefined),
  };
  const clock = new FakeClock(now);
  const service = new SessionWatchdogService(
    repository as unknown as FocusSessionsRepository,
    sessions as unknown as FocusSessionsService,
    clock,
    env,
  );
  return { service, repository, sessions };
}

describe('SessionWatchdogService.run', () => {
  it('BR-SES-14: pauses HOST_LOST after 120 s without a heartbeat, backdated', async () => {
    const heartbeat = new Date(start.getTime() + 10_000);
    const now = new Date(start.getTime() + 140_000);
    const { service, sessions } = watchdog([row({ lastHeartbeatAt: heartbeat })], now);

    await service.run(now);

    expect(sessions.applyHostLost).toHaveBeenCalledWith(
      '00000000-0000-4000-8000-000000000002',
      '00000000-0000-4000-8000-000000000001',
      heartbeat,
    );
    expect(sessions.applyAbandoned).not.toHaveBeenCalled();
  });

  it('does not pause a fresh session inside the heartbeat window', async () => {
    const now = new Date(start.getTime() + 60_000);
    const { service, sessions } = watchdog([row()], now);
    await service.run(now);
    expect(sessions.applyHostLost).not.toHaveBeenCalled();
  });

  it('BR-SES-15: abandons after 6 h without heartbeat or command', async () => {
    const now = new Date(start.getTime() + 6 * 60 * 60 * 1000 + 1);
    const paused = row({ runState: 'PAUSED', pauseReason: 'HOST_LOST', lastHeartbeatAt: start });
    const { service, sessions } = watchdog([paused], now);

    await service.run(now);

    expect(sessions.applyHostLost).not.toHaveBeenCalled();
    expect(sessions.applyAbandoned).toHaveBeenCalledWith(
      paused.userId,
      paused.id,
      now,
    );
  });

  it('BR-SES-16: ends an active session at 12 h wall clock even with heartbeats', async () => {
    const now = new Date(start.getTime() + 12 * 60 * 60 * 1000);
    const { service, sessions } = watchdog([row({ lastHeartbeatAt: now })], now);

    await service.run(now);

    expect(sessions.applyAbandoned).toHaveBeenCalledWith(row().userId, row().id, now);
  });
});
