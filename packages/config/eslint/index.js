const js = require('@eslint/js');
const tseslint = require('typescript-eslint');
const importX = require('eslint-plugin-import-x');
const prettier = require('eslint-config-prettier');

const resolverPath = require.resolve('./resolver.js');

const NODE_GLOBALS = {
  Buffer: 'readonly',
  URL: 'readonly',
  URLSearchParams: 'readonly',
  TextDecoder: 'readonly',
  TextEncoder: 'readonly',
  __dirname: 'readonly',
  __filename: 'readonly',
  clearImmediate: 'readonly',
  clearInterval: 'readonly',
  clearTimeout: 'readonly',
  console: 'readonly',
  exports: 'writable',
  fetch: 'readonly',
  global: 'readonly',
  module: 'writable',
  process: 'readonly',
  require: 'readonly',
  setImmediate: 'readonly',
  setInterval: 'readonly',
  setTimeout: 'readonly',
  structuredClone: 'readonly',
};

const BROWSER_GLOBALS = {
  CustomEvent: 'readonly',
  Event: 'readonly',
  EventTarget: 'readonly',
  File: 'readonly',
  FormData: 'readonly',
  Headers: 'readonly',
  MessageChannel: 'readonly',
  MutationObserver: 'readonly',
  Request: 'readonly',
  Response: 'readonly',
  URL: 'readonly',
  URLSearchParams: 'readonly',
  WebSocket: 'readonly',
  atob: 'readonly',
  btoa: 'readonly',
  cancelAnimationFrame: 'readonly',
  clearInterval: 'readonly',
  clearTimeout: 'readonly',
  console: 'readonly',
  crypto: 'readonly',
  document: 'readonly',
  fetch: 'readonly',
  history: 'readonly',
  indexedDB: 'readonly',
  localStorage: 'readonly',
  location: 'readonly',
  matchMedia: 'readonly',
  navigator: 'readonly',
  performance: 'readonly',
  requestAnimationFrame: 'readonly',
  sessionStorage: 'readonly',
  setInterval: 'readonly',
  setTimeout: 'readonly',
  window: 'readonly',
};

const FORBIDDEN_IMPORTS = [
  {
    name: '@iconify/react',
    message: 'Use the @fokuslah/ui icon registry and <Icon> (ADR 0019).',
  },
  { name: 'iconify-icon', message: 'Use the @fokuslah/ui icon registry and <Icon> (ADR 0019).' },
  { name: 'lucide-react', message: 'Use the @fokuslah/ui icon registry and <Icon> (ADR 0019).' },
  {
    name: '@tabler/icons-react',
    message: 'Use the @fokuslah/ui icon registry and <Icon> (ADR 0019).',
  },
  {
    name: '@tabler/icons-webfont',
    message: 'Use the @fokuslah/ui icon registry and <Icon> (ADR 0019).',
  },
  { name: 'react-icons', message: 'Use the @fokuslah/ui icon registry and <Icon> (ADR 0019).' },
  {
    name: 'next/font/google',
    message: 'Fonts are self-hosted from @fontsource-variable (ADR 0019).',
  },
];

module.exports = function createConfig({
  browser = false,
  globals = {},
  ignores = [],
  noConsole = false,
} = {}) {
  return [
    {
      ignores: [
        '**/node_modules/**',
        '**/dist/**',
        '**/build/**',
        '**/.next/**',
        '**/.turbo/**',
        '**/coverage/**',
        '**/playwright-report/**',
        '**/test-results/**',
        '**/*.d.ts',
        '**/generated/**',
        'apps/android/**',
        'packages/sdk/kotlin/**',
        ...ignores,
      ],
    },
    js.configs.recommended,
    ...tseslint.configs.strict,
    importX.flatConfigs.recommended,
    {
      languageOptions: {
        ecmaVersion: 'latest',
        sourceType: 'module',
        globals: {
          ...(browser ? BROWSER_GLOBALS : {}),
          ...NODE_GLOBALS,
          ...globals,
        },
      },
      settings: {
        'import-x/resolver': { [resolverPath]: {} },
        'import-x/extensions': ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.json'],
      },
      rules: {
        'no-console': noConsole ? 'off' : ['error', { allow: ['warn', 'error'] }],
        'no-unused-vars': 'off',
        '@typescript-eslint/no-unused-vars': [
          'error',
          { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
        ],
        'import-x/no-cycle': ['error', { ignoreExternal: true }],
        // TypeScript already checks module resolution; the plugin resolver is
        // only needed for no-cycle.
        'import-x/no-unresolved': 'off',
        'no-restricted-imports': ['error', { paths: FORBIDDEN_IMPORTS }],
      },
    },
    {
      files: [
        '**/*.test.ts',
        '**/*.test.tsx',
        '**/*.spec.ts',
        '**/*.spec.tsx',
        '**/tests/**/*.ts',
        '**/tests/**/*.tsx',
      ],
      rules: {
        '@typescript-eslint/no-explicit-any': 'off',
        '@typescript-eslint/no-non-null-assertion': 'off',
        'no-console': 'off',
      },
    },
    prettier,
  ];
};
