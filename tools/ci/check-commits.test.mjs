import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { checkRange, messageError } from './check-commits.mjs';

test('accepts conventional subjects, composite scopes, breaking changes, and work-item trailers', () => {
  for (const ref of ['M0-08', 'CR-0002', 'ADR 0020', '#12']) {
    assert.equal(
      messageError(
        `feat(api,web)!: remove old options\n\nReason.\n\nBREAKING CHANGE: removed old options\nRefs: ${ref}\n`,
      ),
      null,
    );
  }
});

test('accepts the guidelines scope used for root contributor documents', () => {
  assert.equal(
    messageError('docs(guidelines): update trunk branch references\n\nRefs: M0-08'),
    null,
  );
});

test('rejects malformed subjects and misplaced or missing trailers', () => {
  for (const msg of [
    'fix(ops): wrong scope\n\nRefs: M0-08',
    'misc(api): wrong type\n\nRefs: M0-08',
    'fix(api): Uppercase.\n\nRefs: M0-08',
    `fix(api): ${'x'.repeat(62)}\n\nRefs: M0-08`,
    'fix(api): move it\nRefs: M0-08',
    'fix(api): move it\n\nRefs: free text',
    'fix(api): move it\n\nUnseparated body\nRefs: M0-08',
    'fix(api): move it\n\nRefs: M0-08\n\nNot a trailer',
  ])
    assert.ok(messageError(msg));
});

test('checks all introduced non-merge commits, not just the head or prior history', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'fokuslah-commitlint-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Fixture');
  git('config', 'user.email', 'fixture@example.invalid');
  git('config', 'commit.gpgsign', 'false');
  git('config', 'core.hooksPath', '.git/no-hooks');
  const commit = (...msg) => {
    git('commit', '-q', '--allow-empty', ...msg.flatMap((m) => ['-m', m]));
    return git('rev-parse', 'HEAD');
  };
  const base = commit('legacy base');
  const first = commit('feat(ci): verify gates', 'Refs: M0-08');
  const bad = commit('invalid intermediate');
  const head = commit('ci(ci): run the suite', 'Refs: M0-08');
  assert.deepEqual(checkRange(base, first, cwd), { count: 1, errors: [] });
  const result = checkRange(base, head, cwd);
  assert.equal(result.count, 3);
  assert.equal(result.errors.length, 1);
  assert.ok(result.errors[0].startsWith(bad.slice(0, 12)));
  const zero = '0'.repeat(40);
  assert.equal(checkRange(zero, first, cwd, 'refs/heads/main').errors.length, 1);
  git('update-ref', 'refs/remotes/origin/master', base);
  git('update-ref', 'refs/remotes/origin/develop', first);
  assert.deepEqual(checkRange(zero, first, cwd, 'refs/heads/develop'), { count: 1, errors: [] });
  assert.deepEqual(checkRange(zero, base, cwd, 'refs/heads/new-branch'), { count: 0, errors: [] });
  assert.deepEqual(checkRange(head, head, cwd), { count: 0, errors: [] });
  assert.throws(() => checkRange('--all', head, cwd), /full base/);
  git('switch', '-q', '-c', 'topic');
  commit('test(ci): verify published assets', 'Refs: M0-08');
  git('switch', '-q', 'main');
  git('merge', '-q', '--no-ff', '-m', 'Merge topic', 'topic');
  assert.deepEqual(checkRange(head, git('rev-parse', 'HEAD'), cwd), { count: 1, errors: [] });
});
