import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const types = 'feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert';
const scopes =
  'web|api|extension|android|schemas|db|shared|contracts|sdk|ui|config|docs|ci|repo|guidelines';
const scope = `(?:${scopes})`;
const header = new RegExp(`^(?:${types})\\(${scope}(?:,${scope})*\\)!?: ([a-z].*)$`);
const refs = /^Refs: (?:M\d+-\d{2}|CR-\d{4}|ADR \d{4}|#[1-9]\d*)$/;

export function messageError(message) {
  const lines = message.replaceAll('\r\n', '\n').trimEnd().split('\n');
  const title = lines[0];
  const subject = header.exec(title)?.[1];
  if (
    !subject ||
    subject !== subject.toLowerCase() ||
    subject !== subject.trimEnd() ||
    title.endsWith('.')
  ) {
    return 'expected type(scope): lowercase subject without a trailing period';
  }
  if (Array.from(title).length >= 72) return 'subject line must be under 72 characters';
  if (lines[1] !== '' || !refs.test(lines.at(-1)))
    return 'expected a final Refs: work-item trailer';
  // An ordinary body paragraph containing "Refs:" is not a Git trailer block.
  const lastBlank = lines.lastIndexOf('');
  if (
    !lines.slice(lastBlank + 1, -1).every((line) => /^(?:[\w-]+|BREAKING CHANGE): \S/.test(line))
  ) {
    return 'separate the trailer block from the body with a blank line';
  }
  return null;
}

export function checkRange(base, head, cwd = process.cwd(), pushedRef = process.env.GITHUB_REF) {
  if (
    ![base, head].every((rev) => typeof rev === 'string' && /^[a-f\d]{40}$/.test(rev)) ||
    /^0+$/.test(head)
  ) {
    throw new Error('expected full base and head Git commit IDs');
  }
  const range = [`${base}..${head}`];
  if (/^0+$/.test(base)) {
    // First branch push: existing remote branches are not newly introduced history.
    // With no prior remote branches (a new repository), check the entire import.
    if (!pushedRef?.startsWith('refs/heads/')) throw new Error('expected the new branch ref');
    const own = 'refs/remotes/origin/' + pushedRef.slice('refs/heads/'.length);
    const remotes = execFileSync(
      'git',
      ['for-each-ref', '--format=%(refname)', 'refs/remotes/origin'],
      {
        cwd,
        encoding: 'utf8',
      },
    )
      .trim()
      .split(/\r?\n/);
    range.splice(
      0,
      1,
      head,
      ...remotes
        .filter((r) => r && r !== own && r !== 'refs/remotes/origin/HEAD')
        .map((r) => '^' + r),
    );
  }
  const log = execFileSync(
    'git',
    ['log', '--no-merges', '-z', '--format=%H%x00%B', ...range, '--'],
    {
      cwd,
      encoding: 'utf8',
      maxBuffer: 16 * 1024 * 1024,
    },
  );
  const fields = log.split('\0');
  const errors = [];
  let count = 0;
  for (let i = 0; i < fields.length - 1; i += 2) {
    const problem = messageError(fields[i + 1]);
    // Log only our own diagnostic and the SHA, never untrusted multiline commit text.
    if (problem) errors.push(`${fields[i].slice(0, 12)}: ${problem}`);
    count++;
  }
  return { count, errors };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [base = process.env.BASE_SHA, head = process.env.HEAD_SHA] = process.argv.slice(2);
  const { count, errors } = checkRange(base, head);
  for (const error of errors) process.stderr.write(error + '\n');
  process.stdout.write(`Checked ${count} non-merge commit(s); ${errors.length} invalid.\n`);
  if (errors.length) process.exitCode = 1;
}
