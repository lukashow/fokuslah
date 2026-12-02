import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import postgres from 'postgres';

import { loadWorkspaceDotEnv } from '../env';

// `pnpm --filter @fokuslah/db test:integration` runs tsx with cwd packages/db;
// load the workspace .env so the test database is reachable without exporting it.
loadWorkspaceDotEnv();

void test('P1 database isolates session evidence and enforces session and goal invariants', async () => {
  const url = process.env.DATABASE_URL_TEST;
  assert.ok(url && new URL(url).pathname.endsWith('_test') && url !== process.env.DATABASE_URL);
  const db = postgres(url, { max: 1 });
  const rollback = new Error('roll back isolated fixtures');
  try {
    await assert.rejects(
      db.begin(async (tx) => {
        const owner = randomUUID(),
          other = randomUUID(),
          session = randomUUID();
        for (const id of [owner, other]) {
          await tx`INSERT INTO users (id,email,password_hash,display_name,terms_version,terms_accepted_at)
          VALUES (${id},${id + '@example.invalid'},'fixture','Fixture','test',now())`;
        }
        await tx`INSERT INTO focus_sessions (id,user_id,name,category,intended_activity,timer_config,monitoring_config,is_monitored,status,current_phase,current_cycle,run_state,pause_reason,phase_started_at,phase_planned_seconds,phase_elapsed_seconds,run_state_changed_at,started_at,local_date)
        VALUES (${session},${owner},'Fixture','STUDY','Fixture','{}','{"components":["SCREEN"]}',true,'ACTIVE','FOCUS',1,'PAUSED','EXTENSION_DISCONNECTED',now(),1500,0,now(),now(),current_date)`;
        await assert.rejects(
          tx.savepoint(
            (
              s,
            ) => s`INSERT INTO screen_checks (user_id,session_id,checked_at,relevance,confidence,reason_code,latency_ms,provider,model)
        VALUES (${other},${session},now(),'RELEVANT',1,'MATCHES_ACTIVITY',1,'mock','fixture')`,
          ),
          { code: '23503', constraint_name: 'screen_checks_session_owner_fk' },
        );
        await assert.rejects(
          tx.savepoint(
            (
              s,
            ) => s`INSERT INTO auth_sessions (user_id,focus_session_id,client_type,family_id,refresh_token_hash,expires_at,last_used_at)
        VALUES (${other},${session},'CAMERA_COMPANION',${randomUUID()},${randomUUID()},now(),now())`,
          ),
          { code: '23503', constraint_name: 'auth_sessions_focus_session_owner_fk' },
        );
        await assert.rejects(
          tx.savepoint(
            (s) =>
              s`INSERT INTO productivity_goals(user_id,period,target_minutes,updated_at) VALUES (${owner},'DAILY',14,now())`,
          ),
          { code: '23514', constraint_name: 'productivity_goals_target_minutes_chk' },
        );
        await tx`INSERT INTO productivity_goals(user_id,period,target_minutes,updated_at) VALUES (${owner},'DAILY',15,now())`;
        throw rollback;
      }),
      (e: unknown) => e === rollback,
    );
  } finally {
    await db.end();
  }
});
