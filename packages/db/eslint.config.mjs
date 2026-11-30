import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const createConfig = require('@fokuslah/eslint-config');

export default [
  ...createConfig(),
  {
    files: ['src/seeds/**/*.ts'],
    rules: {
      'no-console': 'off',
    },
  },
];
