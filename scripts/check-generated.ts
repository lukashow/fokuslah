import { execFileSync } from 'node:child_process';
import { workspace } from './codegen-output';

const generatedPaths = [
  'packages/contracts/openapi.json',
  'packages/sdk/typescript/src/generated',
  'packages/shared/src/constants/limits.generated.json',
  ':(glob)apps/android/app/src/main/res/drawable/ic_tabler_*.xml',
];

/** Unlike git diff alone, status also detects newly generated, untracked resources. */
export function generatedChanges(cwd = workspace): string {
  return execFileSync(
    'git',
    ['status', '--porcelain=v1', '--untracked-files=all', '--', ...generatedPaths],
    {
      cwd,
      encoding: 'utf8',
      windowsHide: true,
    },
  );
}

if (require.main === module) {
  const changes = generatedChanges();
  if (changes) {
    process.stderr.write('Generated artifacts differ from HEAD:\n' + changes);
    process.exitCode = 1;
  } else {
    process.stdout.write('Generated artifacts match HEAD.\n');
  }
}
