import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

/** Nest's runtime injection needs decorator metadata. Keep the Vite output ESM. */
export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: { environment: 'node' },
});
