import { resolve } from 'node:path';
import * as limits from '../packages/shared/src/constants/limits';
import { writeGenerated } from './codegen-output';

const workspace = resolve(__dirname, '..');
const limitsJsonFile = resolve(workspace, 'packages/shared/src/constants/limits.generated.json');

export async function generateLimitsJson(outputPath = limitsJsonFile): Promise<void> {
  const json: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(limits)) {
    if (key.startsWith('__') || key === 'default') continue;
    json[key] = value;
  }

  const sorted = Object.fromEntries(
    Object.entries(json).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  );
  await writeGenerated(outputPath, JSON.stringify(sorted, null, 2) + '\n');
}

if (require.main === module) {
  void generateLimitsJson().catch((err) => {
    process.stderr.write('Limits JSON generation failed.\n' + String(err) + '\n');
    process.exitCode = 1;
  });
}
