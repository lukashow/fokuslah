import createConfig from './index.js';

export default [
  ...createConfig(),
  {
    files: ['**/*.js'],
    rules: {
      // This package itself is CommonJS by design.
      '@typescript-eslint/no-require-imports': 'off',
    },
  },
];
