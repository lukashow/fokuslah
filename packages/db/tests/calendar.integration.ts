import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import postgres from 'postgres';

import { loadWorkspaceDotEnv } from '../env';

// `pnpm --filter @fokuslah/db test:integration` runs tsx with cwd packages/db;
// load the workspace .env so the test database is reachable without exporting it.
loadWorkspaceDotEnv();

// Run explicitly against the migrated test database. Nothing in this test commits.
void test('BR-CAL-04: planned ranges exclude only same-owner overlap', async () => {
  const url = process.env.DATABASE_URL_TEST;
  assert.ok(
    url && new URL(url).pathname.endsWith('_test') && url !== process.env.DATABASE_URL,
    'Set DATABASE_URL_TEST to a separate migrated test database',
  );
  const connection = postgres(url, { max: 1 });
  const rollback = new Error('roll back isolated fixtures');

  try {
    await assert.rejects(
      connection.begin(async (tx) => {
        const makeOwner = async () => {
          const user = randomUUID();
          const task = randomUUID();
          await tx`insert into users(id,email,password_hash,display_name,terms_version,terms_accepted_at)
       values (${user},${user + '@example.invalid'},'unused-fixture','DB test','test',CURRENT_TIMESTAMP)`;
          await tx`insert into tasks(id,user_id,title,sort_order) values (${task},${user},'DB test',0)`;
          return { user, task };
        };
        const first = await makeOwner(),
          other = await makeOwner();
        const block = async (
          owner: typeof first,
          start: string,
          end: string,
          status: 'PLANNED' | 'CANCELLED' = 'PLANNED',
        ) =>
          tx`insert into task_blocks(user_id,task_id,starts_at,ends_at,status,outside_availability) values
       (${owner.user},${owner.task},${'2030-01-01 ' + start + ':00+00'},${'2030-01-01 ' + end + ':00+00'},${status},false)`;
        await block(first, '10:00', '10:30');
        await block(first, '10:30', '11:00'); // half-open boundaries meet
        await block(other, '10:00', '10:30');
        await block(first, '10:00', '10:30', 'CANCELLED');
        // Valid duration but both endpoints are off the 15-minute grid.
        await assert.rejects(
          tx.savepoint(
            (savepoint) => savepoint`
            insert into task_blocks(user_id, task_id, starts_at, ends_at, outside_availability)
            values (${first.user}, ${first.task}, '2030-01-01 14:01+00', '2030-01-01 14:31+00', false)
          `,
          ),
          { code: '23514', constraint_name: 'task_blocks_start_grid_chk' },
        );
        await assert.rejects(
          tx.savepoint(
            (savepoint) => savepoint`
            insert into tasks(user_id, title, sort_order, status, source)
            values (${first.user}, 'invalid user draft', 0, 'DRAFT', 'USER')
          `,
          ),
          { code: '23514', constraint_name: 'tasks_draft_source_chk' },
        );
        await assert.rejects(block(first, '10:15', '10:45'), {
          code: '23P01',
          constraint_name: 'task_blocks_planned_no_overlap',
        });
        throw rollback;
      }),
      (e: unknown) => e === rollback,
    );
  } finally {
    await connection.end();
  }
});
