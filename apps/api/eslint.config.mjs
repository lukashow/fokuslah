import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const createConfig = require('@fokuslah/eslint-config');

export default [
  ...createConfig(),
  {
    files: ['**/*.module.ts'],
    rules: {
      // NestJS modules are intentionally empty decorated classes.
      '@typescript-eslint/no-extraneous-class': 'off',
    },
  },
];
