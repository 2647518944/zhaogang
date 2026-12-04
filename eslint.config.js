const tseslint = require('typescript-eslint');
const { eslintPresetsOfSimple } = require('@lark-apaas/fullstack-presets');

module.exports = tseslint.config(
  {
    ignores: [
      'dist',
      'dist-server',
      'node_modules',
      'source_package',
      'coverage/**',
      'logs/**',
      'tmp/**',
      'temp/**',
      '.playwright-cli/**',
      '.agent/**',
      'client/src/api/gen',
      '**/*.d.ts',
      '**/*.js.map',
    ],
  },
  // Client configuration
  {
    files: ['client/**/*.{ts,tsx}', 'shared/**/*.{ts,tsx}'],
    extends: [
      ...eslintPresetsOfSimple.client,
    ],
    languageOptions: {
      parserOptions: {
        project: './tsconfig.app.json',
      },
    },
    settings: {
      'import/resolver': {
        alias: {
          map: [
            ['@', './client/src'],
            ['@client', './client'],
            ['@shared', './shared'],
          ],
          extensions: ['.js', '.jsx', '.ts', '.tsx'],
        },
      },
    },
  },
  // Worker (Cloudflare runtime, 生产与阿里云 Node 适配器共用同一份代码)
  {
    files: ['worker/**/*.ts', 'shared/**/*.ts'],
    extends: [
      ...eslintPresetsOfSimple.server,
    ],
    languageOptions: {
      parserOptions: {
        project: './worker/tsconfig.json',
      },
    },
    settings: {
      'import/resolver': {
        alias: {
          map: [['@shared', './shared']],
          extensions: ['.js', '.jsx', '.ts', '.tsx'],
        },
      },
    },
  },
  {
    files: ['worker/**/*.ts'],
    rules: {
      // Worker failures are logged by both Cloudflare and the Node adapter.
      'no-console': ['error', { allow: ['error'] }],
    },
  },
);
