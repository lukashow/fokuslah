import { copyFileSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const workspace = fileURLToPath(new URL('../../', import.meta.url));
const directory = join(workspace, 'apps/web/public/media');
const manifest = join(directory, 'manifest.json');

function list(directory, prefix) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const url = prefix + '/' + entry.name;
    if (
      entry.name.startsWith('.') ||
      url === '/media/manifest.json' ||
      url === '/media/catalog.json'
    )
      return [];
    if (entry.isDirectory()) return list(join(directory, entry.name), url);
    // Never allow a symlink or a path outside the built-in self-hosted catalog.
    return entry.isFile() ? [url] : [];
  });
}
const contents = JSON.stringify(list(directory, '/media').sort(), null, 2) + '\n';
if (process.argv.includes('--check') || process.argv.includes('--copy-api')) {
  if (readFileSync(manifest, 'utf8').replaceAll('\r\n', '\n') !== contents) {
    throw new Error('Static media manifest drift: run pnpm generate:media.');
  }
  if (process.argv.includes('--copy-api')) {
    copyFileSync(manifest, join(workspace, 'apps/api/dist/media-manifest.json'));
  }
} else {
  writeFileSync(manifest, contents);
}
