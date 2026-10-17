const js = require('@eslint/js');
const globals = require('globals');

module.exports = [
  {
    ignores: ['node_modules/**', '.expo/**', 'dist/**', 'build/**', 'coverage/**'],
  },
  {
    files: ['app/**/*.{js,jsx}', 'src/**/*.{js,jsx}'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      parserOptions: {
        ecmaFeatures: { jsx: true },
      },
      globals: {
        ...globals.es2021,
        ...globals.browser,
        ...globals.node,
        __DEV__: 'readonly',
      },
    },
    rules: {
      ...js.configs.recommended.rules,
      // Existing legacy screens are being migrated incrementally; warnings are
      // visible without blocking unrelated feature work. Correctness rules fail CI.
      'no-unused-vars': 'warn',
      'no-constant-condition': 'error',
      'no-debugger': 'error',
    },
  },
];
