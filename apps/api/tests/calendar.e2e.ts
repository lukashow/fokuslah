import { randomUUID } from 'node:crypto';
import { taskBlocks, tasks, users, type Database } from '@fokuslah/db';
import type { AuthClientType } from '@fokuslah/shared';
import { describe, expect, it, vi } from 'vitest';
import { DB } from '../src/infrastructure/database/database.module';
import { AuthTokenService } from '../src/modules/auth/auth-token.service';
import { TaskBlockJobsService } from '../src/modules/calendar/task-block-jobs.service';
import { RealtimeEmitter } from '../src/infrastructure/realtime/realtime-emitter';
import { PUSH_SENDER, type PushSender } from '../src/modules/notifications/push-sender';
import { CalendarRepository } from '../src/modules/calendar/calendar.repository';
import { useApiFixture } from './fixtures/app';

describe('M5-02 calendar API', () => {
  const f = useApiFixture();
  const api = '/api/v1';
  const db = () => f().app.get<Database>(DB);
  const token = (id: string, clientType: AuthClientType = 'WEB') => ({
    authorization:
      'Bearer ' +
      f().app.get(AuthTokenService).signAccessToken({
        id,
        clientType,
        status: 'ACTIVE',
        role: 'USER',
        authSessionId: randomUUID(),
      }).accessToken,
  });
  const owner = async () => {
    const id = randomUUID();
    await db()
      .insert(users)
      .values({
        id,
        email: id + '@example.test',
        passwordHash: 'fixture-not-for-login',
        displayName: 'M5 fixture',
        status: 'ACTIVE',
        termsVersion: 'e2e',
        termsAcceptedAt: f().clock.now(),
        emailVerifiedAt: f().clock.now(),
      });
    return { id, headers: token(id) };
  };

  const mondayWindow = {
    weekday: 'MONDAY',
    startTime: '09:00',
    endTime: '12:00',
    isPreferred: false,
  };

  it('requires an active account and denies companion tokens', async () => {
    const user = await owner();
    await f().http.get(`${api}/calendar?from=2026-01-01&to=2026-01-07`).expect(401);
    await f()
      .http.get(`${api}/calendar?from=2026-01-01&to=2026-01-07`)
      .set(token(user.id, 'CAMERA_COMPANION'))
      .expect(403);
    await f().http.get(`${api}/availability-windows`).set(user.headers).expect(200);
  });

  it('AC-CAL-09: rejects ranges longer than 62 days', async () => {
    const user = await owner();
    const allowed = await f()
      .http.get(`${api}/calendar?from=2026-01-01&to=2026-03-03`)
      .set(user.headers)
      .expect(200);
    expect(allowed.body.from).toBe('2026-01-01');
    expect(allowed.body.to).toBe('2026-03-03');
    const error = await f()
      .http.get(`${api}/calendar?from=2026-01-01&to=2026-03-04`)
      .set(user.headers)
      .expect(400);
    expect(error.body.error.code).toBe('CALENDAR_RANGE_TOO_LARGE');
    const freeTime = await f()
      .http.get(`${api}/calendar/free-time?from=2026-01-01&to=2026-03-04`)
      .set(user.headers)
      .expect(400);
    expect(freeTime.body.error.code).toBe('CALENDAR_RANGE_TOO_LARGE');
  });

  it('AC-CAL-03: rejects overlapping availability and stores a valid replacement', async () => {
    const user = await owner();
    const overlap = await f()
      .http.put(`${api}/availability-windows`)
      .set(user.headers)
      .send({ windows: [mondayWindow, { ...mondayWindow, startTime: '11:00', endTime: '13:00' }] })
      .expect(409);
    expect(overlap.body.error.code).toBe('AVAILABILITY_OVERLAP');

    const saved = await f()
      .http.put(`${api}/availability-windows`)
      .set(user.headers)
      .send({ windows: [mondayWindow] })
      .expect(200);
    expect(saved.body).toHaveLength(1);
    expect(saved.body[0]).toMatchObject({ startTime: '09:00', endTime: '12:00' });

    const listed = await f().http.get(`${api}/availability-windows`).set(user.headers).expect(200);
    expect(listed.body).toHaveLength(1);

    const fallback = await f()
      .http.put(`${api}/availability-windows`)
      .set(user.headers)
      .send({ windows: [] })
      .expect(200);
    expect(fallback.body).toEqual([]);
  });

  it('enforces the availability cap', async () => {
    const user = await owner();
    const error = await f()
      .http.put(`${api}/availability-windows`)
      .set(user.headers)
      .send({
        windows: Array.from({ length: 51 }, () => ({
          weekday: 'TUESDAY',
          startTime: '09:00',
          endTime: '10:00',
          isPreferred: false,
        })),
      })
      .expect(409);
    expect(error.body.error.code).toBe('AVAILABILITY_LIMIT');
  });

  it('manages fixed blocks with owner isolation', async () => {
    const user = await owner();
    const other = await owner();
    const { body: block } = await f()
      .http.post(`${api}/fixed-blocks`)
      .set(user.headers)
      .send({
        title: 'Sleep',
        category: 'SLEEP',
        weekdays: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'],
        startTime: '23:30',
        endTime: '07:00',
        color: 'slate',
      })
      .expect(201);
    expect(block).toMatchObject({ title: 'Sleep', startTime: '23:30', endTime: '07:00' });
    const list = await f().http.get(`${api}/fixed-blocks`).set(user.headers).expect(200);
    expect(list.body).toHaveLength(1);
    await f()
      .http.patch(`${api}/fixed-blocks/${block.id}`)
      .set(other.headers)
      .send({ title: 'x' })
      .expect(404);
    const updated = await f()
      .http.patch(`${api}/fixed-blocks/${block.id}`)
      .set(user.headers)
      .send({ title: 'Night sleep' })
      .expect(200);
    expect(updated.body.title).toBe('Night sleep');
    await f().http.delete(`${api}/fixed-blocks/${block.id}`).set(user.headers).expect(204);
    await f().http.get(`${api}/fixed-blocks`).set(user.headers).expect(200, []);
  });

  it('AC-CAL-04/09: free time uses the default availability and honors fixed blocks', async () => {
    const user = await owner();
    const free = await f()
      .http.get(`${api}/calendar/free-time?from=2026-01-05&to=2026-01-05`)
      .set(user.headers)
      .expect(200);
    expect(free.body.totalMinutes).toBe(14 * 60);
    expect(free.body.intervals).toHaveLength(1);
    expect(free.body.intervals[0]).toMatchObject({ isPreferred: false });

    await f()
      .http.post(`${api}/fixed-blocks`)
      .set(user.headers)
      .send({
        title: 'Class',
        category: 'CLASS',
        weekdays: ['MONDAY'],
        startTime: '09:00',
        endTime: '10:00',
        color: 'sky',
      })
      .expect(201);
    const withClass = await f()
      .http.get(`${api}/calendar/free-time?from=2026-01-05&to=2026-01-05`)
      .set(user.headers)
      .expect(200);
    expect(withClass.body.totalMinutes).toBe(13 * 60);
    expect(withClass.body.intervals).toHaveLength(2);
  });

  it('AC-CAL-05: the calendar view returns auto-placed flexible occurrences', async () => {
    const user = await owner();
    const { body: block } = await f()
      .http.post(`${api}/flexible-blocks`)
      .set(user.headers)
      .send({
        title: 'Gym',
        category: 'EXERCISE',
        durationMinutes: 120,
        timesPerWeek: 3,
        windowStart: '18:00',
        windowEnd: '23:00',
        color: 'violet',
      })
      .expect(201);
    expect(block).toMatchObject({ durationMinutes: 120, timesPerWeek: 3 });

    const view = await f()
      .http.get(`${api}/calendar?from=2026-01-01&to=2026-01-04`)
      .set(user.headers)
      .expect(200);
    const placed = view.body.flexible.filter(
      (item: { startsAt: string | null }) => item.startsAt !== null,
    );
    expect(placed).toHaveLength(3);
    expect(placed.map((item: { startsAt: string }) => item.startsAt)).toEqual([
      '2026-01-01T21:00:00.000Z',
      '2026-01-02T21:00:00.000Z',
      '2026-01-03T21:00:00.000Z',
    ]);
    expect(
      view.body.flexible.every(
        (item: { placedBy: string; warning: string | null }) =>
          item.placedBy === 'AUTO' && item.warning === null,
      ),
    ).toBe(true);
  });

  it('persists unplaceable occurrences with FLEXIBLE_UNPLACED', async () => {
    const user = await owner();
    await f()
      .http.post(`${api}/flexible-blocks`)
      .set(user.headers)
      .send({
        title: 'Impossible',
        category: 'EXERCISE',
        durationMinutes: 120,
        timesPerWeek: 3,
        windowStart: '08:00',
        windowEnd: '09:00',
        color: 'violet',
      })
      .expect(201);
    const view = await f()
      .http.get(`${api}/calendar?from=2026-01-01&to=2026-01-04`)
      .set(user.headers)
      .expect(200);
    expect(view.body.flexible).toHaveLength(3);
    expect(
      view.body.flexible.every(
        (item: { startsAt: string | null; warning: string | null; placedBy: string }) =>
          item.startsAt === null &&
          item.warning === 'FLEXIBLE_UNPLACED' &&
          item.placedBy === 'AUTO',
      ),
    ).toBe(true);
  });

  it('clears an AUTO placement that loses its only slot', async () => {
    const user = await owner();
    await f()
      .http.post(`${api}/flexible-blocks`)
      .set(user.headers)
      .send({
        title: 'Thursday only',
        category: 'EXERCISE',
        durationMinutes: 60,
        timesPerWeek: 1,
        allowedWeekdays: ['THURSDAY'],
        windowStart: '18:00',
        windowEnd: '19:00',
        color: 'violet',
      })
      .expect(201);
    const before = await f()
      .http.get(`${api}/calendar?from=2026-01-01&to=2026-01-04`)
      .set(user.headers)
      .expect(200);
    expect(before.body.flexible[0].startsAt).toBe('2026-01-01T18:00:00.000Z');

    await f()
      .http.post(`${api}/calendar-events`)
      .set(user.headers)
      .send({
        title: 'Busy',
        startsAt: '2026-01-01T18:00:00.000Z',
        endsAt: '2026-01-01T19:00:00.000Z',
        isBusy: true,
        color: 'rose',
      })
      .expect(201);
    const after = await f()
      .http.get(`${api}/calendar?from=2026-01-01&to=2026-01-04`)
      .set(user.headers)
      .expect(200);
    expect(after.body.flexible).toHaveLength(1);
    expect(after.body.flexible[0]).toMatchObject({
      startsAt: null,
      endsAt: null,
      placedBy: 'AUTO',
      warning: 'FLEXIBLE_UNPLACED',
    });
  });

  it('AC-CAL-06: a busy event re-places an AUTO occurrence and only flags a USER one', async () => {
    const user = await owner();
    await f()
      .http.post(`${api}/flexible-blocks`)
      .set(user.headers)
      .send({
        title: 'Gym',
        category: 'EXERCISE',
        durationMinutes: 120,
        timesPerWeek: 3,
        windowStart: '18:00',
        windowEnd: '23:00',
        color: 'violet',
      })
      .expect(201);
    const before = await f()
      .http.get(`${api}/calendar?from=2026-01-01&to=2026-01-07`)
      .set(user.headers)
      .expect(200);
    const thursday = before.body.flexible.find(
      (item: { startsAt: string | null }) => item.startsAt === '2026-01-01T21:00:00.000Z',
    );
    expect(thursday).toBeDefined();

    await f()
      .http.post(`${api}/calendar-events`)
      .set(user.headers)
      .send({
        title: 'Call',
        startsAt: '2026-01-01T21:00:00.000Z',
        endsAt: '2026-01-01T23:00:00.000Z',
        isBusy: true,
        color: 'rose',
      })
      .expect(201);
    const after = await f()
      .http.get(`${api}/calendar?from=2026-01-01&to=2026-01-07`)
      .set(user.headers)
      .expect(200);
    const moved = after.body.flexible.find(
      (item: { flexibleBlockId: string; startsAt: string | null }) =>
        item.startsAt !== null && item.startsAt.startsWith('2026-01-01'),
    );
    expect(moved).toBeDefined();
    expect(moved.startsAt).toBe('2026-01-01T19:00:00.000Z');

    // Lock Friday at 20:00 and then put a busy event over it.
    const friday = after.body.flexible.find(
      (item: { startsAt: string | null }) => item.startsAt === '2026-01-02T21:00:00.000Z',
    );
    const locked = await f()
      .http.put(`${api}/flexible-placements/${friday.id}`)
      .set(user.headers)
      .send({ startsAt: '2026-01-02T20:00:00.000Z' })
      .expect(200);
    expect(locked.body).toMatchObject({
      startsAt: '2026-01-02T20:00:00.000Z',
      placedBy: 'USER',
      hasConflict: false,
    });
    await f()
      .http.post(`${api}/calendar-events`)
      .set(user.headers)
      .send({
        title: 'Overlap',
        startsAt: '2026-01-02T20:00:00.000Z',
        endsAt: '2026-01-02T21:00:00.000Z',
        isBusy: true,
        color: 'rose',
      })
      .expect(201);
    const conflicted = await f()
      .http.get(`${api}/calendar?from=2026-01-01&to=2026-01-07`)
      .set(user.headers)
      .expect(200);
    const kept = conflicted.body.flexible.find(
      (item: { id: string }) => item.id === locked.body.id,
    );
    expect(kept).toMatchObject({
      startsAt: '2026-01-02T20:00:00.000Z',
      placedBy: 'USER',
      hasConflict: true,
    });
  });

  it('rejects a conflicting user placement and one outside its week', async () => {
    const user = await owner();
    await f()
      .http.post(`${api}/flexible-blocks`)
      .set(user.headers)
      .send({
        title: 'Gym',
        category: 'EXERCISE',
        durationMinutes: 60,
        timesPerWeek: 1,
        windowStart: '18:00',
        windowEnd: '23:00',
        color: 'violet',
      })
      .expect(201);
    const view = await f()
      .http.get(`${api}/calendar?from=2026-01-01&to=2026-01-07`)
      .set(user.headers)
      .expect(200);
    const placement = view.body.flexible[0];
    await f()
      .http.post(`${api}/calendar-events`)
      .set(user.headers)
      .send({
        title: 'Busy',
        startsAt: '2026-01-02T18:00:00.000Z',
        endsAt: '2026-01-02T19:00:00.000Z',
        isBusy: true,
        color: 'rose',
      })
      .expect(201);
    const conflict = await f()
      .http.put(`${api}/flexible-placements/${placement.id}`)
      .set(user.headers)
      .send({ startsAt: '2026-01-02T18:30:00.000Z' })
      .expect(409);
    expect(conflict.body.error.code).toBe('CALENDAR_SLOT_CONFLICT');
    const outsideWeek = await f()
      .http.put(`${api}/flexible-placements/${placement.id}`)
      .set(user.headers)
      .send({ startsAt: '2026-01-12T18:00:00.000Z' })
      .expect(400);
    expect(outsideWeek.body.error.code).toBe('VALIDATION_FAILED');

    // 2026-01-04 is the Sunday of the placement's week; +60 min ends at the
    // week boundary (allowed), +75 min crosses into the next week (rejected).
    const crossesWeek = await f()
      .http.put(`${api}/flexible-placements/${placement.id}`)
      .set(user.headers)
      .send({ startsAt: '2026-01-04T23:15:00.000Z' })
      .expect(400);
    expect(crossesWeek.body.error.code).toBe('VALIDATION_FAILED');
    const endsAtBoundary = await f()
      .http.put(`${api}/flexible-placements/${placement.id}`)
      .set(user.headers)
      .send({ startsAt: '2026-01-04T23:00:00.000Z' })
      .expect(200);
    expect(endsAtBoundary.body.endsAt).toBe('2026-01-05T00:00:00.000Z');
    const offGrid = await f()
      .http.put(`${api}/flexible-placements/${placement.id}`)
      .set(user.headers)
      .send({ startsAt: '2026-01-02T18:00:30.000Z' })
      .expect(400);
    expect(offGrid.body.error.code).toBe('VALIDATION_FAILED');
  });

  it('splits preferred free time and overlays task blocks', async () => {
    const user = await owner();
    await f()
      .http.put(`${api}/availability-windows`)
      .set(user.headers)
      .send({
        windows: [
          {
            weekday: 'MONDAY',
            startTime: '09:00',
            endTime: '12:00',
            isPreferred: true,
          },
        ],
      })
      .expect(200);
    const free = await f()
      .http.get(`${api}/calendar/free-time?from=2026-01-05&to=2026-01-05`)
      .set(user.headers)
      .expect(200);
    expect(free.body.totalMinutes).toBe(180);
    expect(free.body.intervals).toEqual([expect.objectContaining({ isPreferred: true })]);

    const taskId = randomUUID();
    await db().insert(tasks).values({
      id: taskId,
      userId: user.id,
      title: 'Read chapter 3',
      status: 'TODO',
      priority: 'MEDIUM',
      sortOrder: 1000,
    });
    await db()
      .insert(taskBlocks)
      .values({
        id: randomUUID(),
        userId: user.id,
        taskId,
        startsAt: new Date('2026-01-05T09:00:00.000Z'),
        endsAt: new Date('2026-01-05T10:00:00.000Z'),
        status: 'PLANNED',
        source: 'USER',
        isLocked: true,
        outsideAvailability: false,
      });
    const view = await f()
      .http.get(`${api}/calendar?from=2026-01-05&to=2026-01-05`)
      .set(user.headers)
      .expect(200);
    expect(view.body.taskBlocks).toEqual([
      expect.objectContaining({
        taskId,
        title: 'Read chapter 3',
        status: 'PLANNED',
        isLocked: true,
      }),
    ]);
    expect(view.body.freeMinutesByDay['2026-01-05']).toBe(120);
  });

  it('isolates calendar reads between owners', async () => {
    const first = await owner();
    const second = await owner();
    await f()
      .http.post(`${api}/calendar-events`)
      .set(first.headers)
      .send({
        title: 'Private',
        startsAt: '2026-01-02T09:00:00.000Z',
        endsAt: '2026-01-02T10:00:00.000Z',
        color: 'amber',
      })
      .expect(201);
    const view = await f()
      .http.get(`${api}/calendar?from=2026-01-01&to=2026-01-07`)
      .set(second.headers)
      .expect(200);
    expect(view.body.events).toEqual([]);
    expect(view.body.fixed).toEqual([]);
    expect(view.body.flexible).toEqual([]);
    const events = await f()
      .http.get(`${api}/calendar-events?from=2026-01-01&to=2026-01-07`)
      .set(second.headers)
      .expect(200);
    expect(events.body).toEqual([]);
  });

  it('AC-CAL-07: validates task blocks, overlaps and outside availability', async () => {
    const user = await owner();
    const other = await owner();
    const task = await f()
      .http.post(`${api}/tasks`)
      .set(user.headers)
      .send({ title: 'Read chapter 3' })
      .expect(201);
    const { body: inside } = await f()
      .http.post(`${api}/task-blocks`)
      .set(user.headers)
      .send({
        taskId: task.body.id,
        startsAt: '2026-01-05T09:00:00.000Z',
        endsAt: '2026-01-05T10:00:00.000Z',
      })
      .expect(201);
    expect(inside).toMatchObject({
      status: 'PLANNED',
      source: 'USER',
      isLocked: true,
      outsideAvailability: false,
    });

    const overlap = await f()
      .http.post(`${api}/task-blocks`)
      .set(user.headers)
      .send({
        taskId: task.body.id,
        startsAt: '2026-01-05T09:30:00.000Z',
        endsAt: '2026-01-05T10:30:00.000Z',
      })
      .expect(409);
    expect(overlap.body.error.code).toBe('TASK_BLOCK_OVERLAP');

    const outside = await f()
      .http.post(`${api}/task-blocks`)
      .set(user.headers)
      .send({
        taskId: task.body.id,
        startsAt: '2026-01-05T23:00:00.000Z',
        endsAt: '2026-01-05T23:30:00.000Z',
      })
      .expect(201);
    expect(outside.body.outsideAvailability).toBe(true);

    // A past block inside availability is not flagged just because it started.
    const earlier = await f()
      .http.post(`${api}/task-blocks`)
      .set(user.headers)
      .send({
        taskId: task.body.id,
        startsAt: '2025-12-31T09:00:00.000Z',
        endsAt: '2025-12-31T09:30:00.000Z',
      })
      .expect(201);
    expect(earlier.body.outsideAvailability).toBe(false);

    const view = await f()
      .http.get(`${api}/calendar?from=2026-01-05&to=2026-01-05`)
      .set(user.headers)
      .expect(200);
    expect(view.body.taskBlocks).toHaveLength(2);
    expect(view.body.taskBlocks[0]).toMatchObject({ title: 'Read chapter 3' });

    await f()
      .http.patch(`${api}/task-blocks/${inside.id}`)
      .set(other.headers)
      .send({ startsAt: '2026-01-06T09:00:00.000Z' })
      .expect(404);
    const offGrid = await f()
      .http.patch(`${api}/task-blocks/${inside.id}`)
      .set(user.headers)
      .send({ startsAt: '2026-01-05T09:10:00.000Z' })
      .expect(400);
    expect(offGrid.body.error.code).toBe('VALIDATION_FAILED');
  });

  it('AC-CAL-08/11: missed sweep, status transitions and task completion', async () => {
    const user = await owner();
    const futureTask = await f()
      .http.post(`${api}/tasks`)
      .set(user.headers)
      .send({ title: 'Future task' })
      .expect(201);
    const future = await f()
      .http.post(`${api}/task-blocks`)
      .set(user.headers)
      .send({
        taskId: futureTask.body.id,
        startsAt: '2026-01-05T09:00:00.000Z',
        endsAt: '2026-01-05T10:00:00.000Z',
      })
      .expect(201);
    // AC-CAL-11: completing the task cancels its future planned block.
    await f()
      .http.patch(`${api}/tasks/${futureTask.body.id}`)
      .set(user.headers)
      .send({ status: 'DONE' })
      .expect(200);
    const cancelled = await f()
      .http.get(`${api}/calendar?from=2026-01-05&to=2026-01-05`)
      .set(user.headers)
      .expect(200);
    expect(cancelled.body.taskBlocks[0].status).toBe('CANCELLED');

    // A PLANNED block ending more than 60 minutes ago becomes MISSED.
    const pastTask = await f()
      .http.post(`${api}/tasks`)
      .set(user.headers)
      .send({ title: 'Past task' })
      .expect(201);
    const past = await f()
      .http.post(`${api}/task-blocks`)
      .set(user.headers)
      .send({
        taskId: pastTask.body.id,
        startsAt: '2025-12-31T22:00:00.000Z',
        endsAt: '2025-12-31T22:30:00.000Z',
      })
      .expect(201);
    const realtime = vi.spyOn(f().app.get(RealtimeEmitter), 'toUser');
    await f().app.get(TaskBlockJobsService).runMissed(f().clock.now());
    const statusEvent = realtime.mock.calls.find(
      ([userId, event, payload]) =>
        userId === user.id &&
        event === 'calendar:updated' &&
        (payload as { reason: string }).reason === 'STATUS',
    );
    expect(statusEvent).toBeDefined();
    const pastView = await f()
      .http.get(`${api}/calendar?from=2025-12-31&to=2025-12-31`)
      .set(user.headers)
      .expect(200);
    expect(pastView.body.taskBlocks[0].status).toBe('MISSED');

    // DONE -> PLANNED only when the block is still in the future.
    await f()
      .http.patch(`${api}/task-blocks/${past.body.id}`)
      .set(user.headers)
      .send({ status: 'DONE' })
      .expect(200);
    const revivePast = await f()
      .http.patch(`${api}/task-blocks/${past.body.id}`)
      .set(user.headers)
      .send({ status: 'PLANNED' })
      .expect(409);
    expect(revivePast.body.error.code).toBe('TASK_BLOCK_INVALID_STATUS');

    // DONE -> PLANNED is allowed while the block is still in the future.
    const reviveTask = await f()
      .http.post(`${api}/tasks`)
      .set(user.headers)
      .send({ title: 'Revive task' })
      .expect(201);
    const futureBlock = await f()
      .http.post(`${api}/task-blocks`)
      .set(user.headers)
      .send({
        taskId: reviveTask.body.id,
        startsAt: '2026-01-06T09:00:00.000Z',
        endsAt: '2026-01-06T10:00:00.000Z',
      })
      .expect(201);
    await f()
      .http.patch(`${api}/task-blocks/${futureBlock.body.id}`)
      .set(user.headers)
      .send({ status: 'DONE' })
      .expect(200);
    const revived = await f()
      .http.patch(`${api}/task-blocks/${futureBlock.body.id}`)
      .set(user.headers)
      .send({ status: 'PLANNED' })
      .expect(200);
    expect(revived.body.status).toBe('PLANNED');
    void future;
  });

  it('FR-CAL-07: reminds once, suppresses with an active session and respects the window', async () => {
    const user = await owner();
    const suppressed = await owner();
    const away = await owner();
    const createTask = async (headers: Record<string, string>, title: string) => {
      const { body } = await f().http.post(`${api}/tasks`).set(headers).send({ title }).expect(201);
      return body.id as string;
    };
    const createBlock = (headers: Record<string, string>, taskId: string, startsAt: string) =>
      f()
        .http.post(`${api}/task-blocks`)
        .set(headers)
        .send({
          taskId,
          startsAt,
          endsAt: new Date(new Date(startsAt).getTime() + 30 * 60_000).toISOString(),
        })
        .expect(201);

    const task = await createTask(user.headers, 'Reminder task');
    const suppressedTask = await createTask(suppressed.headers, 'Suppressed task');
    const awayTask = await createTask(away.headers, 'Away task');
    f().clock.setNow(new Date('2026-01-01T00:10:00.000Z'));
    await createBlock(user.headers, task, '2026-01-01T00:15:00.000Z');
    await createBlock(suppressed.headers, suppressedTask, '2026-01-01T00:15:00.000Z');
    await createBlock(away.headers, awayTask, '2026-01-01T00:30:00.000Z');

    const repository = f().app.get(CalendarRepository);
    const sessions = vi
      .spyOn(repository, 'hasActiveSession')
      .mockImplementation(async (userId) => userId === suppressed.id);
    const jobs = f().app.get(TaskBlockJobsService);
    const push = vi.spyOn(f().app.get<PushSender>(PUSH_SENDER), 'send');
    await jobs.runReminders(f().clock.now());
    await jobs.runReminders(f().clock.now());

    // One delivery per push channel (WEB_PUSH + ANDROID_PUSH); the second tick
    // is a dedupe hit, so the total stays at two.
    const delivered = push.mock.calls.filter(([userId]) => userId === user.id);
    expect(delivered).toHaveLength(2);
    expect(new Set(delivered.map(([, channel]) => channel))).toEqual(
      new Set(['WEB_PUSH', 'ANDROID_PUSH']),
    );
    expect(push.mock.calls.filter(([userId]) => userId === suppressed.id)).toHaveLength(0);
    expect(push.mock.calls.filter(([userId]) => userId === away.id)).toHaveLength(0);

    sessions.mockRestore();
    vi.restoreAllMocks();
    f().clock.setNow(new Date('2026-01-01T00:00:00.000Z'));
  });

  it('AC-ANL-09: schedule adherence excludes cancelled and counts missed', async () => {
    const seed = async (statuses: string[]) => {
      const user = await owner();
      const task = await f()
        .http.post(`${api}/tasks`)
        .set(user.headers)
        .send({ title: 'Adherence task' })
        .expect(201);
      for (const [index, status] of statuses.entries()) {
        const hour = 9 + index;
        const { body: block } = await f()
          .http.post(`${api}/task-blocks`)
          .set(user.headers)
          .send({
            taskId: task.body.id,
            startsAt: `2025-12-31T${String(hour).padStart(2, '0')}:00:00.000Z`,
            endsAt: `2025-12-31T${String(hour).padStart(2, '0')}:30:00.000Z`,
          })
          .expect(201);
        if (status !== 'PLANNED') {
          await f()
            .http.patch(`${api}/task-blocks/${block.id}`)
            .set(user.headers)
            .send({ status })
            .expect(200);
        }
      }
      return user;
    };
    const clean = await seed(['DONE', 'DONE', 'DONE', 'CANCELLED']);
    const withMissed = await seed(['DONE', 'DONE', 'DONE', 'MISSED']);
    const first = await f()
      .http.get(`${api}/analytics/schedule?from=2025-12-31&to=2025-12-31`)
      .set(clean.headers)
      .expect(200);
    expect(first.body).toMatchObject({
      totalPassed: 3,
      done: 3,
      cancelled: 1,
      adherencePercent: 100,
    });
    const second = await f()
      .http.get(`${api}/analytics/schedule?from=2025-12-31&to=2025-12-31`)
      .set(withMissed.headers)
      .expect(200);
    expect(second.body).toMatchObject({ totalPassed: 4, done: 3, adherencePercent: 75 });
    expect(second.body.missedMinutes).toBe(30);
  });

  it('manages events and countdowns', async () => {
    const user = await owner();
    const { body: event } = await f()
      .http.post(`${api}/calendar-events`)
      .set(user.headers)
      .send({
        title: 'Exam',
        startsAt: '2026-01-02T09:00:00.000Z',
        endsAt: '2026-01-02T11:00:00.000Z',
        isCountdown: true,
        color: 'amber',
      })
      .expect(201);
    expect(event).toMatchObject({ isBusy: true, isCountdown: true });

    for (const day of ['03', '04', '05']) {
      await f()
        .http.post(`${api}/calendar-events`)
        .set(user.headers)
        .send({
          title: `Countdown ${day}`,
          startsAt: `2026-01-${day}T09:00:00.000Z`,
          isCountdown: true,
          color: 'amber',
        })
        .expect(201);
    }
    const countdowns = await f()
      .http.get(`${api}/calendar/countdowns`)
      .set(user.headers)
      .expect(200);
    expect(countdowns.body).toHaveLength(3);
    expect(countdowns.body[0]).toEqual({
      eventId: event.id,
      title: 'Exam',
      startsAt: '2026-01-02T09:00:00.000Z',
    });

    const invalid = await f()
      .http.post(`${api}/calendar-events`)
      .set(user.headers)
      .send({
        title: 'Backwards',
        startsAt: '2026-01-02T10:00:00.000Z',
        endsAt: '2026-01-02T09:00:00.000Z',
        color: 'amber',
      })
      .expect(400);
    expect(invalid.body.error.code).toBe('VALIDATION_FAILED');

    const other = await owner();
    await f()
      .http.patch(`${api}/calendar-events/${event.id}`)
      .set(other.headers)
      .send({ title: 'x' })
      .expect(404);
    await f()
      .http.patch(`${api}/calendar-events/${event.id}`)
      .set(user.headers)
      .send({ title: 'Final exam', isBusy: false })
      .expect(200);
    await f().http.delete(`${api}/calendar-events/${event.id}`).set(user.headers).expect(204);
  });
});
