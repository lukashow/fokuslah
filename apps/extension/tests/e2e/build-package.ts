import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';

export default function setup() {
  // Isolate WXT's production NODE_ENV and build config from the live API test process.
  // Other Chrome/Firefox builds must not replace this unpacked package while
  // Chromium is lazily opening its first popup, options or blocked document.
  const base = resolve(tmpdir());
  const out = mkdtempSync(join(base, 'fokuslah-m7-03-wxt-'));
  const clean = () => {
    if (dirname(out) !== base || !out.startsWith(join(base, 'fokuslah-m7-03-wxt-')))
      throw new Error('Unexpected QA package path');
    rmSync(out, { recursive: true, force: true });
  };
  process.env.FOKUSLAH_QA_PACKAGE = join(out, 'chrome-mv3');
  try {
    execFileSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        "import {build} from 'wxt'; await build({browser:'chrome',manifestVersion:3,outDir:process.env.FOKUSLAH_QA_OUT})",
      ],
      {
        stdio: 'inherit',
        windowsHide: true,
        env: {
          ...process.env,
          FOKUSLAH_QA_OUT: out,
          WXT_API_URL: 'http://127.0.0.1:4373/api/v1',
          WXT_REALTIME_URL: 'http://127.0.0.1:4373',
          WXT_WEB_APP_URL: 'http://127.0.0.1:3373',
        },
      },
    );
  } catch (error) {
    clean();
    throw error;
  }
  return clean;
}
