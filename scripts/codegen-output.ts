import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

export const workspace = resolve(__dirname, '..');
export const contractFile = resolve(workspace, 'packages/contracts/openapi.json');
export const sdkTypesFile = resolve(workspace, 'packages/sdk/typescript/src/generated/schema.d.ts');

/** Never truncate a last-known-good artifact. A byte-identical generation is a no-op. */
export async function writeGenerated(file: string, contents: string): Promise<void> {
  const previous = await readFile(file, 'utf8').catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') throw error;
    return undefined;
  });
  if (previous === contents) return;
  await mkdir(dirname(file), { recursive: true });
  const temp = file + '.' + randomUUID() + '.tmp';
  try {
    await writeFile(temp, contents, { flag: 'wx' });
    await rename(temp, file);
  } finally {
    await unlink(temp).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'ENOENT') throw error;
    });
  }
}
