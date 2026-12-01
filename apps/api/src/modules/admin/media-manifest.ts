import { Injectable } from '@nestjs/common';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** Only read a trusted, build-generated catalog, never a path supplied by an admin. */
@Injectable()
export class MediaManifest {
  private urls?: ReadonlySet<string>;
  has(path: string): boolean {
    if (!this.urls) {
      const appRoot = resolve(__dirname, '../..');
      // Standalone builds bundle the checked list. Source-mode tests and watch mode
      // (which clears dist on restart) use the same artifact from the workspace.
      const bundled = resolve(appRoot, 'media-manifest.json');
      const manifest = existsSync(bundled)
        ? bundled
        : resolve(appRoot, '../../web/public/media/manifest.json');
      const list: unknown = JSON.parse(readFileSync(manifest, 'utf8'));
      if (
        !Array.isArray(list) ||
        !list.every((url): url is string => typeof url === 'string' && url.startsWith('/media/'))
      ) {
        throw new Error('Invalid static media manifest');
      }
      this.urls = new Set(list);
    }
    return path.startsWith('/media/') && this.urls.has(path);
  }
}
