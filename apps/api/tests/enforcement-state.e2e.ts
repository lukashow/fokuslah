import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Test, type TestingModule } from '@nestjs/testing';
import { eq } from 'drizzle-orm';
import {
  enforcementSettings,
  enforcementOverrides,
  focusSessions,
  focusSessionEvents,
  users,
  type Database,
} from '@fokuslah/db';
import { AppModule } from '../src/app.module';
import { Clock, FakeClock } from '../src/common/clock/clock';
import { API_ENV, type ApiEnv } from '../src/config/env';
import { DB } from '../src/infrastructure/database/database.module';
import { AuthTokenService } from '../src/modules/auth/auth-token.service';
import { EnforcementStateService } from '../src/modules/enforcement/enforcement-state.service';
import { EnforcementVersions } from '../src/modules/enforcement/enforcement-versions';
import { EnforcementRefreshWorker } from '../src/modules/enforcement/enforcement-refresh.worker';
import { screenFixture } from './fixtures/screen-check';

describe('M7-01 durable enforcement inputs and refresh', () => {
  const clock = new FakeClock(new Date('2026-01-01T08:00:00Z'));
  let module: TestingModule,
    db: Database,
    states: EnforcementStateService,
    versions: EnforcementVersions,
    worker: EnforcementRefreshWorker;
  const owners: string[] = [];
  beforeAll(async () => {
    module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(Clock)
      .useValue(clock)
      .compile();
    await module.init();
    module.get<ApiEnv>(API_ENV).FEATURE_BROWSER_ENFORCEMENT = true;
    db = module.get(DB);
    states = module.get(EnforcementStateService);
    versions = module.get(EnforcementVersions);
    worker = module.get(EnforcementRefreshWorker);
  });
  afterAll(async () => {
    for (const owner of owners) {
      await versions.forget(owner);
      await db.delete(users).where(eq(users.id, owner));
    }
    await module?.close();
  });
  async function setup() {
    const f = await screenFixture(db, module.get(AuthTokenService), clock.now());
    owners.push(f.id);
    await db.insert(enforcementSettings).values({ userId: f.id, focusModeEnabled: true });
    return f;
  }
  it.each(['RESUMED', 'AUTO_RESUMED', 'PHASE_STARTED'] as const)(
    'never resurrects a temporary unlock after %s',
    async (type) => {
      const f = await setup();
      const phase = type === 'PHASE_STARTED' ? 'SHORT_BREAK' : 'FOCUS';
      await db
        .update(focusSessions)
        .set({ currentPhase: phase, runState: 'PAUSED', pauseReason: 'USER' })
        .where(eq(focusSessions.id, f.sessionId));
      await db
        .insert(enforcementOverrides)
        .values({
          kind: 'TEMPORARY_UNLOCK',
          userId: f.id,
          focusSessionId: f.sessionId,
          startedAt: clock.now(),
          endsAt: new Date(+clock.now() + 600_000),
        });
      expect((await states.get(f.id)).unlock?.kind).toBe('TEMPORARY_UNLOCK');
      clock.advance(1000);
      await db
        .insert(focusSessionEvents)
        .values({
          sessionId: f.sessionId,
          type,
          occurredAt: clock.now(),
          payload: type === 'PHASE_STARTED' ? { phase: 'FOCUS', cycle: 2 } : {},
        });
      // Simulate a subsequent eligible pause in the same session before time expiry.
      await db
        .update(focusSessions)
        .set({ currentPhase: 'FOCUS', runState: 'PAUSED', pauseReason: 'USER' })
        .where(eq(focusSessions.id, f.sessionId));
      const again = await states.get(f.id);
      expect(again.unlock).toBeUndefined();
      expect(again.focusLock.active).toBe(true);
    },
  );
  it('reconciles an opted-in owner after losing just its Redis lease; keeps identical GETs stable', async () => {
    const f = await setup();
    const before = await states.get(f.id);
    await versions.forget(f.id);
    clock.advance(1000);
    expect(await states.currentVersion(f.id)).toBe(0);
    await worker.reconcile();
    const issued = await states.currentVersion(f.id);
    expect(issued).toBeGreaterThan(before.version);
    expect(await states.get(f.id)).toMatchObject({ version: issued, focusLock: { active: true } });
  });
});
