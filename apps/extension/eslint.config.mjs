import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const createConfig = require('@fokuslah/eslint-config');
export default createConfig({
  browser: true,
  globals: { chrome: 'readonly' },
  noConsole: true,
  ignores: ['**/.wxt/**', '**/.output/**'],
});
