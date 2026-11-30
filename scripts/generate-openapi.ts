import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { contractFile, workspace, writeGenerated } from './codegen-output';

/** dist/openapi.js is the M0-05 offline bootstrap. Its stdout contains only sorted JSON. */
export async function generateOpenApi(): Promise<void> {
  const json = execFileSync(process.execPath, [resolve(workspace, 'apps/api/dist/openapi.js')], {
    cwd: workspace,
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
    windowsHide: true,
    env: { ...process.env, OPENAPI_GENERATE: '1' },
  });
  const document = JSON.parse(json);
  if (typeof document?.openapi !== 'string' || !Object.keys(document.paths ?? {}).length) {
    throw new Error('Offline builder returned an empty or invalid API contract.');
  }
  await writeGenerated(contractFile, json);
}

if (require.main === module) {
  void generateOpenApi().catch(() => {
    process.stderr.write('OpenAPI generation failed; build the API and its dependencies first.\n');
    process.exitCode = 1;
  });
}
