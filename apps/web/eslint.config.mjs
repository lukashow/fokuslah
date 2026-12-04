import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const createConfig = require('@fokuslah/eslint-config');

export default createConfig({
  browser: true,
  ignores: [
    'public/sw.js',
    'public/models/screen-siglip-v1/**',
    // Local-only staged MediaPipe runtime (tools/stage-face-landmarker.mjs).
    'public/models/face-v1/**',
    'WEB_TEMP/**',
    'WEB_DEMO/**',
  ],
});
