// Browser variant of the shared flat ESLint config.
//
// Same rules as the base config, plus browser globals (window, document,
// fetch, ...) and JSX parsing. Frontend packages extend this instead of the
// base so they don't need to depend on `globals` themselves.
//
// Usage in a package's own eslint.config.js:
//   import browser from '@northwind/config/eslint-browser';
//   export default browser;

import globals from 'globals';

import base from './eslint.config.js';

export default [
  ...base,
  {
    files: ['**/*.{ts,tsx,js,jsx}'],
    languageOptions: {
      globals: {
        ...globals.browser,
      },
      parserOptions: {
        ecmaFeatures: { jsx: true },
      },
    },
  },
];
